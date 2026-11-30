import { Request, Response } from 'express'
import prisma from '../config/prisma'
import { Prisma } from '@prisma/client'

export async function getClients(req: Request, res: Response) {
  try {
    const requestedPage = Number(req.query.page) || 1
    const page = Math.min(100000, Math.max(1, Math.floor(requestedPage)))
    const requestedLimit = Number(req.query.limit) || 10
    const limit = Math.min(100, Math.max(1, Math.floor(requestedLimit)))
    const search = String(req.query.search || '').trim().slice(0, 100)

    const where = {
      isActive: true,
      ...(search
        ? {
            name: {
              contains: search,
              mode: 'insensitive' as const,
            },
          }
        : {}),
    }

    const [clients, total, totalBranches] = await Promise.all([
      prisma.client.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          branches: {
            orderBy: {
              name: 'asc',
            },
          },
        },
        orderBy: {
          name: 'asc',
        },
      }),
      prisma.client.count({ where }),
      prisma.branch.count({ where: { client: { isActive: true } } }),
    ])

    return res.status(200).json({
      success: true,
      data: clients,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      stats: {
        total,
        totalBranches,
      },
    })
  } catch (error) {
    console.error('Get clients error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data client',
    })
  }
}

export async function createClient(req: Request, res: Response) {
  try {
    const { name, description } = req.body

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Nama client wajib diisi',
      })
    }

    const trimmedName = name.trim()

    if (trimmedName.length > 200) {
      return res.status(400).json({
        success: false,
        message: 'Nama client maksimal 200 karakter',
      })
    }

    if (
      description !== undefined &&
      description !== null &&
      (typeof description !== 'string' || description.length > 5000)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Deskripsi maksimal 5000 karakter',
      })
    }

    const client = await prisma.client.create({
      data: {
        name: trimmedName,
        description:
          typeof description === 'string'
            ? description.trim() || null
            : null,
      },
      include: {
        branches: true,
      },
    })

    return res.status(201).json({
      success: true,
      message: 'Client berhasil dibuat',
      data: client,
    })
  } catch (error) {
    console.error('Create client error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal membuat client',
    })
  }
}

export async function createBranch(req: Request, res: Response) {
  try {
    const clientId = String(req.params.clientId)
    const { name, address } = req.body

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'ID client tidak valid',
      })
    }

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Nama branch wajib diisi',
      })
    }

    const trimmedName = name.trim()

    if (trimmedName.length > 200) {
      return res.status(400).json({
        success: false,
        message: 'Nama branch maksimal 200 karakter',
      })
    }

    if (
      address !== undefined &&
      address !== null &&
      (typeof address !== 'string' || address.length > 1000)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Alamat maksimal 1000 karakter',
      })
    }

    const client = await prisma.client.findUnique({
      where: { id: clientId },
    })

    if (!client || !client.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Client tidak ditemukan atau tidak aktif',
      })
    }

    const branch = await prisma.branch.create({
      data: {
        name: trimmedName,
        address: typeof address === 'string' ? address.trim() || null : null,
        clientId,
      },
    })

    return res.status(201).json({
      success: true,
      message: 'Branch berhasil dibuat',
      data: branch,
    })
  } catch (error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({
        success: false,
        message: 'Nama branch sudah digunakan oleh client ini',
      })
    }

    console.error('Create branch error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal membuat branch',
    })
  }
}
