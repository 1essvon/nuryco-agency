
import type { Request, Response } from 'express'
import prisma from '../config/prisma'

export async function getBriefs(req: Request, res: Response) {
  try {
    const briefs = await prisma.brief.findMany({
      include: {
        project: {
          include: {
            client: {
              select: {
                name: true,
              },
            },
            branch: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        createdBy: {
          select: {
            id: true,
            name: true,
          },
        },
        assets: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    return res.status(200).json({
      success: true,
      data: briefs,
      total: briefs.length,
    })
  } catch (error) {
    console.error('Get briefs error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data brief',
    })
  }
}

export async function createBrief(req: Request, res: Response) {
  try {
    const { title, content, projectId } = req.body

    if (!title || !content || !projectId) {
      return res.status(400).json({
        success: false,
        message: 'Judul, isi brief, dan project wajib diisi',
      })
    }

    const userId = req.authUserId

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'User tidak terautentikasi',
      })
    }

    const project = await prisma.project.findUnique({
      where: {
        id: projectId,
      },
    })

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project tidak ditemukan',
      })
    }

    const brief = await prisma.brief.create({
      data: {
        title: title.trim(),
        content: content.trim(),
        projectId,
        createdById: userId,
      },
      include: {
        project: {
          include: {
            client: {
              select: {
                name: true,
              },
            },
            branch: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        createdBy: {
          select: {
            id: true,
            name: true,
          },
        },
        assets: true,
      },
    })

    return res.status(201).json({
      success: true,
      message: 'Brief berhasil dibuat',
      data: brief,
    })
  } catch (error) {
    console.error('Create brief error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal membuat brief',
    })
  }
}

export async function deleteBrief(req: Request, res: Response) {
  try {
    const id = String(req.params.id)

    const brief = await prisma.brief.findUnique({
      where: { id },
    })

    if (!brief) {
      return res.status(404).json({
        success: false,
        message: 'Brief tidak ditemukan',
      })
    }

    await prisma.brief.delete({
      where: { id },
    })

    return res.status(200).json({
      success: true,
      message: 'Brief berhasil dihapus',
    })
  } catch (error) {
    console.error('Delete brief error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal menghapus brief',
    })
  }
}