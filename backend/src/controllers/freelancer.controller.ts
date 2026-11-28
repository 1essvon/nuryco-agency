import type { Request, Response } from 'express'
import bcrypt from 'bcrypt'
import prisma from '../config/prisma'

async function checkManager(req: Request, res: Response) {
  const user = await prisma.user.findUnique({
    where: { id: req.authUserId },
    select: { role: true },
  })

  if (!user || !['FOUNDER', 'MANAGEMENT'].includes(user.role)) {
    res.status(403).json({
      success: false,
      message: 'Anda tidak memiliki akses',
    })
    return false
  }

  return true
}

export async function getFreelancers(req: Request, res: Response) {
  try {
    if (!(await checkManager(req, res))) return

    const freelancers = await prisma.user.findMany({
      where: { role: 'FREELANCER' },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: {
            assignments: true,
            submissions: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    return res.status(200).json({
      success: true,
      data: freelancers,
      total: freelancers.length,
    })
  } catch (error) {
    console.error('Get freelancers error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data freelancer',
    })
  }
}

export async function createFreelancer(req: Request, res: Response) {
  try {
    if (!(await checkManager(req, res))) return

    const { name, email, password } = req.body

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof email !== 'string' ||
      !email.trim() ||
      typeof password !== 'string' ||
      password.length < 8
    ) {
      return res.status(400).json({
        success: false,
        message: 'Nama, email, dan password minimal 8 karakter wajib diisi',
      })
    }

    const normalizedEmail = email.trim().toLowerCase()

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    })

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Email sudah digunakan',
      })
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    const freelancer = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        role: 'FREELANCER',
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    })

    return res.status(201).json({
      success: true,
      message: 'Freelancer berhasil ditambahkan',
      data: freelancer,
    })
  } catch (error) {
    console.error('Create freelancer error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal menambahkan freelancer',
    })
  }
}

export async function updateFreelancer(req: Request, res: Response) {
  try {
    if (!(await checkManager(req, res))) return

    const id = String(req.params.id)
    const { name, email } = req.body

    const freelancer = await prisma.user.findFirst({
      where: { id, role: 'FREELANCER' },
    })

    if (!freelancer) {
      return res.status(404).json({
        success: false,
        message: 'Freelancer tidak ditemukan',
      })
    }

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof email !== 'string' ||
      !email.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Nama dan email wajib diisi',
      })
    }

    const normalizedEmail = email.trim().toLowerCase()

    const existingEmail = await prisma.user.findFirst({
      where: {
        email: normalizedEmail,
        id: { not: id },
      },
    })

    if (existingEmail) {
      return res.status(409).json({
        success: false,
        message: 'Email sudah digunakan',
      })
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        name: name.trim(),
        email: normalizedEmail,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    })

    return res.status(200).json({
      success: true,
      message: 'Freelancer berhasil diperbarui',
      data: updated,
    })
  } catch (error) {
    console.error('Update freelancer error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui freelancer',
    })
  }
}

export async function toggleFreelancerStatus(req: Request, res: Response) {
  try {
    if (!(await checkManager(req, res))) return

    const id = String(req.params.id)

    const freelancer = await prisma.user.findFirst({
      where: { id, role: 'FREELANCER' },
    })

    if (!freelancer) {
      return res.status(404).json({
        success: false,
        message: 'Freelancer tidak ditemukan',
      })
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { isActive: !freelancer.isActive },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
      },
    })

    return res.status(200).json({
      success: true,
      message: updated.isActive
        ? 'Akun freelancer berhasil diaktifkan'
        : 'Akun freelancer berhasil dinonaktifkan',
      data: updated,
    })
  } catch (error) {
    console.error('Toggle freelancer status error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengubah status freelancer',
    })
  }
}
