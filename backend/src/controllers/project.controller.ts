import type { Request, Response } from 'express'
import prisma from '../config/prisma'
import type { Prisma, ProjectStatus } from '@prisma/client'

export async function getProjects(req: Request, res: Response) {
  try {
    const requestedPage = Number(req.query.page) || 1
    const page = Math.min(100000, Math.max(1, Math.floor(requestedPage)))
    const requestedLimit = Number(req.query.limit) || 10
    const limit = Math.min(100, Math.max(1, Math.floor(requestedLimit)))
    const search = String(req.query.search || '').trim().slice(0, 100)
    const status = String(req.query.status || '').toUpperCase()

    let projectStatus: ProjectStatus | undefined

    if (status === 'ACTIVE' || status === 'COMPLETED' || status === 'ARCHIVED') {
      projectStatus = status
    } else if (status) {
      return res.status(400).json({
        success: false,
        message: 'Status project tidak valid',
      })
    }

    const where: Prisma.ProjectWhereInput = {}

    if (projectStatus) where.status = projectStatus

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { client: { name: { contains: search, mode: 'insensitive' } } },
      ]
    }

    const [projects, total, active, completed, archived] =
      await Promise.all([
        prisma.project.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          include: {
            client: {
              select: { id: true, name: true },
            },
            branch: {
              select: { id: true, name: true },
            },
            createdBy: {
              select: { id: true, name: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.project.count({ where }),
        prisma.project.count({ where: { status: 'ACTIVE' } }),
        prisma.project.count({ where: { status: 'COMPLETED' } }),
        prisma.project.count({ where: { status: 'ARCHIVED' } }),
      ])

    return res.status(200).json({
      success: true,
      data: projects,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      stats: {
        total: active + completed + archived,
        active,
        completed,
        archived,
      },
    })
  } catch (error) {
    console.error('Get projects error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data project',
    })
  }
}

export async function getProjectById(req: Request, res: Response) {
  try {
    const id = String(req.params.id)

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ) {
      return res.status(400).json({
        success: false,
        message: 'ID project tidak valid',
      })
    }

    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        client: {
          select: {
            id: true,
            name: true,
          },
        },
        branch: {
          select: {
            id: true,
            name: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            name: true,
          },
        },
        briefs: {
          orderBy: {
            createdAt: 'desc',
          },
        },
        tasks: {
          orderBy: {
            createdAt: 'desc',
          },
        },
        assets: true,
        _count: {
          select: {
            briefs: true,
            tasks: true,
            assets: true,
          },
        },
      },
    })

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project tidak ditemukan',
      })
    }

    return res.status(200).json({
      success: true,
      data: project,
    })
  } catch (error) {
    console.error('Get project detail error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil detail project',
    })
  }
}

export async function createProject(req: Request, res: Response) {
  try {
    const {
      name,
      description,
      clientId,
      branchId,
      status,
      startDate,
      endDate,
    } = req.body

    const createdById = req.authUserId

    if (!createdById) {
      return res.status(401).json({
        success: false,
        message: 'User tidak terautentikasi',
      })
    }

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Nama project wajib diisi',
      })
    }

    if (name.trim().length > 200) {
      return res.status(400).json({
        success: false,
        message: 'Nama project maksimal 200 karakter',
      })
    }

    if (description !== undefined && description !== null && typeof description !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Deskripsi project harus berupa teks',
      })
    }

    if (typeof description === 'string' && description.trim().length > 5000) {
      return res.status(400).json({
        success: false,
        message: 'Deskripsi project maksimal 5000 karakter',
      })
    }

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    if (typeof clientId !== 'string' || !uuidRegex.test(clientId)) {
      return res.status(400).json({
        success: false,
        message: 'Client ID tidak valid',
      })
    }

    if (branchId && (typeof branchId !== 'string' || !uuidRegex.test(branchId))) {
      return res.status(400).json({
        success: false,
        message: 'Branch ID tidak valid',
      })
    }

    const validStatuses = ['ACTIVE', 'COMPLETED', 'ARCHIVED']

    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status project tidak valid',
      })
    }

    const client = await prisma.client.findUnique({
      where: { id: clientId },
    })

    if (!client) {
      return res.status(400).json({
        success: false,
        message: 'Client tidak ditemukan',
      })
    }

    if (branchId) {
      const branch = await prisma.branch.findFirst({
        where: {
          id: branchId,
          clientId,
        },
      })

      if (!branch) {
        return res.status(400).json({
          success: false,
          message: 'Branch tidak sesuai dengan client yang dipilih',
        })
      }
    }

    if (
      (startDate && typeof startDate !== 'string') ||
      (endDate && typeof endDate !== 'string')
    ) {
      return res.status(400).json({
        success: false,
        message: 'Tanggal harus berupa teks',
      })
    }

    const parsedStartDate = startDate ? new Date(startDate) : null
    const parsedEndDate = endDate ? new Date(endDate) : null

    if (
      (parsedStartDate && isNaN(parsedStartDate.getTime())) ||
      (parsedEndDate && isNaN(parsedEndDate.getTime()))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Format tanggal tidak valid',
      })
    }

    if (
      parsedStartDate &&
      parsedEndDate &&
      parsedEndDate < parsedStartDate
    ) {
      return res.status(400).json({
        success: false,
        message: 'Tanggal selesai tidak boleh sebelum tanggal mulai',
      })
    }

    const project = await prisma.project.create({
      data: {
        name: name.trim(),
        description: description?.trim() || null,
        status: status || 'ACTIVE',
        startDate: parsedStartDate,
        endDate: parsedEndDate,
        clientId,
        branchId: branchId || null,
        createdById,
      },
      include: {
        client: {
          select: {
            id: true,
            name: true,
          },
        },
        branch: {
          select: {
            id: true,
            name: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    return res.status(201).json({
      success: true,
      message: 'Project berhasil dibuat',
      data: project,
    })
  } catch (error) {
    console.error('Create project error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal membuat project',
    })
  }
}
