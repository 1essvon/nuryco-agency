import type { Request, Response } from 'express'
import bcrypt from 'bcrypt'
import prisma from '../config/prisma'
import { Prisma } from '@prisma/client'
import { emailSchema } from '../utils/auth.validation'

export async function getFreelancers(req: Request, res: Response) {
  try {

    const requestedPage = Number.parseInt(String(req.query.page || '1'), 10) || 1
    const page = Math.min(100000, Math.max(1, requestedPage))
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(String(req.query.limit || '10'), 10) || 10),
    )
    const search = String(req.query.search || '').trim().slice(0, 100)

    const where: Prisma.UserWhereInput = {
      role: 'FREELANCER',
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    }

    const freelancerWhere = { role: 'FREELANCER' as const }

    const [freelancers, total, activeCount, inactiveCount, assignmentAggregate] =
      await Promise.all([
        prisma.user.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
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
        }),
        prisma.user.count({ where }),
        prisma.user.count({ where: { ...freelancerWhere, isActive: true } }),
        prisma.user.count({ where: { ...freelancerWhere, isActive: false } }),
        prisma.taskAssignment.aggregate({
          where: { user: { role: 'FREELANCER' } },
          _count: { id: true },
        }),
      ])

    return res.status(200).json({
      success: true,
      data: freelancers,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      stats: {
        total: activeCount + inactiveCount,
        active: activeCount,
        inactive: inactiveCount,
        assignments: assignmentAggregate._count.id,
      },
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

    const { name, email, password } = req.body

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      name.trim().length > 200 ||
      typeof email !== 'string' ||
      !email.trim() ||
      email.trim().length > 254 ||
      !emailSchema.safeParse(email).success ||
      typeof password !== 'string' ||
      password.length < 8 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      return res.status(400).json({
        success: false,
        message: 'Nama maksimal 200 karakter, email valid, dan password 8-72 byte wajib diisi',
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
  } catch (error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({
        success: false,
        message: 'Email sudah digunakan',
      })
    }

    console.error('Create freelancer error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal menambahkan freelancer',
    })
  }
}

export async function updateFreelancer(req: Request, res: Response) {
  try {

    const id = String(req.params.id)
    const { name, email } = req.body

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'ID freelancer tidak valid',
      })
    }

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
      name.trim().length > 200 ||
      typeof email !== 'string' ||
      !email.trim() ||
      email.trim().length > 254 ||
      !emailSchema.safeParse(email).success
    ) {
      return res.status(400).json({
        success: false,
        message: 'Nama maksimal 200 karakter dan email harus valid',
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
  } catch (error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({
        success: false,
        message: 'Email sudah digunakan',
      })
    }

    console.error('Update freelancer error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui freelancer',
    })
  }
}

export async function toggleFreelancerStatus(req: Request, res: Response) {
  try {

    const id = String(req.params.id)

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'ID freelancer tidak valid',
      })
    }

    const freelancer = await prisma.user.findFirst({
      where: { id, role: 'FREELANCER' },
    })

    if (!freelancer) {
      return res.status(404).json({
        success: false,
        message: 'Freelancer tidak ditemukan',
      })
    }

    // UC-02: deactivating an account that still holds active tasks needs an
    // explicit confirmation (the UI offers a takeover first).
    if (freelancer.isActive && req.body?.confirm !== true) {
      const activeTasks = await prisma.task.findMany({
        where: {
          status: { not: 'COMPLETED' },
          assignments: { some: { userId: id, status: 'ACTIVE' } },
        },
        select: { id: true, title: true, status: true, deadline: true },
      })
      if (activeTasks.length > 0) {
        return res.status(409).json({
          success: false,
          code: 'HAS_ACTIVE_TASKS',
          message: `Freelancer masih memegang ${activeTasks.length} tugas aktif. Alihkan tugas terlebih dahulu atau konfirmasi untuk tetap menonaktifkan.`,
          activeTasks,
        })
      }
    }

    const result = await prisma.user.updateMany({
      where: {
        id,
        role: 'FREELANCER',
        isActive: freelancer.isActive,
      },
      data: {
        isActive: !freelancer.isActive,
        tokenVersion: { increment: 1 },
      },
    })

    if (result.count === 0) {
      return res.status(409).json({
        success: false,
        message: 'Status freelancer berubah. Muat ulang lalu coba kembali.',
      })
    }

    const updated = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
      },
    })

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: 'Freelancer tidak ditemukan',
      })
    }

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
