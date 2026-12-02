
import type { Request, Response } from 'express'
import prisma from '../config/prisma'
import { z } from 'zod'
import { handler, HttpError, parseBody, uuidParam } from '../lib/http'

export async function getBriefs(req: Request, res: Response) {
  try {
    const requestedPage = Number.parseInt(String(req.query.page || '1'), 10) || 1
    const page = Math.min(100000, Math.max(1, requestedPage))
    const requestedLimit = Number.parseInt(String(req.query.limit || '10'), 10) || 10
    const limit = Math.min(100, Math.max(1, requestedLimit))
    const search = String(req.query.search || '').trim().slice(0, 100)

    const where = search ? {
      OR: [
        { title: { contains: search, mode: 'insensitive' as const } },
        { content: { contains: search, mode: 'insensitive' as const } },
        { project: { name: { contains: search, mode: 'insensitive' as const } } },
        { project: { client: { name: { contains: search, mode: 'insensitive' as const } } } },
      ],
    } : {}

    const [briefs, total, projectStats] = await Promise.all([
      prisma.brief.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          project: {
            include: {
              client: { select: { name: true } },
              branch: { select: { id: true, name: true } },
            },
          },
          createdBy: { select: { id: true, name: true } },
          assets: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.brief.count({ where }),
      prisma.brief.findMany({
        select: { projectId: true },
        distinct: ['projectId'],
      }),
    ])

    return res.status(200).json({
      success: true,
      data: briefs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      stats: {
        total,
        projects: projectStats.length,
      },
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

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Judul brief wajib diisi',
      })
    }

    if (title.trim().length > 200) {
      return res.status(400).json({
        success: false,
        message: 'Judul brief maksimal 200 karakter',
      })
    }

    if (typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Isi brief wajib diisi',
      })
    }

    if (content.trim().length > 20000) {
      return res.status(400).json({
        success: false,
        message: 'Isi brief maksimal 20000 karakter',
      })
    }

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    if (typeof projectId !== 'string' || !uuidRegex.test(projectId)) {
      return res.status(400).json({
        success: false,
        message: 'Project ID tidak valid',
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

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ) {
      return res.status(400).json({
        success: false,
        message: 'ID brief tidak valid',
      })
    }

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
const briefUpdateSchema = z.object({
  title: z.string().trim().min(1, 'Judul brief wajib diisi').max(200, 'Judul brief maksimal 200 karakter').optional(),
  content: z.string().trim().min(1, 'Isi brief wajib diisi').max(20000, 'Isi brief maksimal 20000 karakter').optional(),
})

/** PUT /api/briefs/:id — UC-04 ubah brief (Manajemen/Founder). */
export const updateBrief = handler('memperbarui brief', async (req, res) => {
  const id = uuidParam(req, 'id', 'ID brief')
  const input = parseBody(briefUpdateSchema, req.body)
  const exists = await prisma.brief.findUnique({ where: { id }, select: { id: true } })
  if (!exists) throw new HttpError(404, 'Brief tidak ditemukan')
  const brief = await prisma.brief.update({
    where: { id },
    data: input,
    include: { project: { select: { id: true, name: true } }, createdBy: { select: { id: true, name: true } } },
  })
  res.json({ success: true, message: 'Brief diperbarui', data: brief })
})

/** GET /api/briefs/:id — detail with its tasks ("tugas ada di dalam brief"). */
export const getBriefById = handler('mengambil brief', async (req, res) => {
  const id = uuidParam(req, 'id', 'ID brief')
  const brief = await prisma.brief.findUnique({
    where: { id },
    include: {
      project: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true } },
      tasks: {
        orderBy: { deadline: 'asc' },
        select: {
          id: true,
          title: true,
          status: true,
          deadline: true,
          contentType: true,
          assignments: { where: { status: 'ACTIVE' }, select: { user: { select: { id: true, name: true } } } },
        },
      },
    },
  })
  if (!brief) throw new HttpError(404, 'Brief tidak ditemukan')
  res.json({ success: true, data: brief })
})
