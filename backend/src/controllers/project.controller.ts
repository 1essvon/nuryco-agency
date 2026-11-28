import type { Request, Response } from 'express'
import prisma from '../config/prisma'

export async function getProjects(req: Request, res: Response) {
  try {
    const projects = await prisma.project.findMany({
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
      orderBy: {
        createdAt: 'desc',
      },
    })

    return res.status(200).json({
      success: true,
      data: projects,
      total: projects.length,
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

    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: 'Client wajib dipilih',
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
