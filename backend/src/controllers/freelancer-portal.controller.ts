import type { Request, Response } from 'express'
import prisma from '../config/prisma'
import { z } from 'zod'
import { checkDraftLink } from '../domain/draft-link'
import { checkManualTransition } from '../domain/task-status'
import { currentUser, handler, HttpError, parseBody, uuidParam } from '../lib/http'
import { changeTaskStatus } from '../domain/task-events'
import { notifyRoles } from '../domain/notify'

export async function getFreelancerTasks(req: Request, res: Response) {
  try {

    const userId = req.authUserId!

    const tasks = await prisma.task.findMany({
      where: {
        assignments: {
          some: {
            userId,
            status: 'ACTIVE',
          },
        },
      },
      include: {
        project: {
          select: {
            id: true,
            name: true,
            client: {
              select: {
                id: true,
                name: true,
              },
            },
            branch: { select: { id: true, name: true } },
          },
        },
        assignments: {
          where: {
            userId,
            status: 'ACTIVE',
          },
          select: {
            assignedAt: true,
          },
        },
        assets: true,
        brief: { select: { id: true, title: true, content: true } },
        helpRequests: {
          where: { requestedById: userId },
          orderBy: { createdAt: 'desc' },
          select: { id: true, category: true, message: true, status: true, createdAt: true },
        },
        submissions: {
          where: {
            submittedById: userId,
          },
          orderBy: {
            submittedAt: 'desc',
          },
          include: {
            revisions: {
              orderBy: {
                createdAt: 'desc',
              },
              include: {
                reviewer: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    return res.status(200).json({
      success: true,
      data: tasks,
      total: tasks.length,
    })
  } catch (error) {
    console.error('Get freelancer tasks error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil task freelancer',
    })
  }
}

export async function getFreelancerTaskById(req: Request, res: Response) {
  try {

    const userId = req.authUserId!
    const id = String(req.params.id)

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'ID task tidak valid',
      })
    }

    // FR-03c: a task taken over from this freelancer stays visible (read-only).
    const task = await prisma.task.findFirst({
      where: {
        id,
        assignments: {
          some: {
            userId,
            status: { in: ['ACTIVE', 'TAKEN_OVER'] },
          },
        },
      },
      include: {
        project: {
          select: {
            id: true,
            name: true,
            client: {
              select: {
                id: true,
                name: true,
              },
            },
            branch: { select: { id: true, name: true } },
          },
        },
        assignments: {
          where: {
            userId,
            status: 'ACTIVE',
          },
          select: {
            assignedAt: true,
          },
        },
        assets: true,
        brief: { select: { id: true, title: true, content: true } },
        helpRequests: {
          where: { requestedById: userId },
          orderBy: { createdAt: 'desc' },
          select: { id: true, category: true, message: true, status: true, createdAt: true },
        },
        submissions: {
          where: {
            submittedById: userId,
          },
          orderBy: {
            submittedAt: 'desc',
          },
          include: {
            revisions: {
              orderBy: {
                createdAt: 'desc',
              },
              include: {
                reviewer: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
          },
        },
      },
    })

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task tidak ditemukan atau bukan tugas Anda',
      })
    }

    return res.status(200).json({
      success: true,
      data: task,
    })
  } catch (error) {
    console.error('Get freelancer task detail error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil detail task',
    })
  }
}

export async function createFreelancerSubmission(
  req: Request,
  res: Response,
) {
  try {

    const userId = req.authUserId!
    const taskId = String(req.params.id)
    const { fileUrl, notes } = req.body

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(taskId)) {
      return res.status(400).json({
        success: false,
        message: 'ID task tidak valid',
      })
    }

    const link = checkDraftLink(fileUrl)
    if (!link.ok) {
      return res.status(400).json({ success: false, message: link.message })
    }
    const trimmedFileUrl = link.url

    if (
      notes !== undefined &&
      (typeof notes !== 'string' || notes.length > 2000)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Catatan maksimal 2000 karakter',
      })
    }

    const assignment = await prisma.taskAssignment.findFirst({
      where: {
        taskId,
        userId,
        status: 'ACTIVE',
      },
      include: {
        task: {
          select: {
            id: true,
            status: true,
            title: true,
            takenOverAt: true,
          },
        },
      },
    })

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: 'Task tidak ditemukan atau bukan tugas Anda',
      })
    }

    if (assignment.task.status === 'COMPLETED') {
      return res.status(400).json({
        success: false,
        message: 'Task sudah selesai',
      })
    }

    const latestSubmission = await prisma.submission.findFirst({
      where: {
        taskId,
        submittedById: userId,
      },
      orderBy: {
        submittedAt: 'desc',
      },
    })

    if (latestSubmission?.status === 'PENDING') {
      return res.status(400).json({
        success: false,
        message: 'Submission sebelumnya masih menunggu review',
      })
    }

    const submission = await prisma.$transaction(async (tx) => {
      const newSubmission = await tx.submission.create({
        data: {
          fileUrl: trimmedFileUrl,
          notes: typeof notes === 'string' ? notes.trim() || null : null,
          taskId,
          submittedById: userId,
          status: 'PENDING',
        },
        include: {
          task: {
            select: {
              id: true,
              title: true,
            },
          },
        },
      })

      await changeTaskStatus(tx, {
        taskId,
        from: assignment.task.status,
        to: 'REVIEW',
        byId: userId,
        note: 'Draf diunggah',
      })
      await notifyRoles(tx, ['FOUNDER', 'MANAGEMENT'], {
        type: 'DRAFT_SUBMITTED',
        title: 'Draf baru menunggu review',
        message: `Draf untuk "${assignment.task.title}" telah diunggah.`,
        taskId,
      })

      return newSubmission
    })

    return res.status(201).json({
      success: true,
      message: 'Submission berhasil dikirim',
      data: submission,
    })
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      return res.status(409).json({
        success: false,
        message: 'Submission masih menunggu review',
      })
    }

    console.error('Create freelancer submission error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengirim submission',
    })
  }
}

export async function getFreelancerSubmissions(
  req: Request,
  res: Response,
) {
  try {

    const requestedPage = Number.parseInt(String(req.query.page ?? '1'), 10) || 1
    const page = Math.min(100000, Math.max(1, requestedPage))
    const requestedLimit = Number.parseInt(String(req.query.limit ?? '10'), 10) || 10
    const limit = Math.min(100, Math.max(1, requestedLimit))
    const skip = (page - 1) * limit

    const [submissions, total] = await Promise.all([
      prisma.submission.findMany({
        where: {
          submittedById: req.authUserId!,
        },
      include: {
        task: {
          include: {
            project: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        revisions: {
          orderBy: {
            createdAt: 'desc',
          },
          include: {
            reviewer: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
        orderBy: {
          submittedAt: 'desc',
        },
        skip,
        take: limit,
      }),
      prisma.submission.count({
        where: {
          submittedById: req.authUserId!,
        },
      }),
    ])

    return res.status(200).json({
      success: true,
      data: submissions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    console.error('Get freelancer submissions error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil riwayat submission',
    })
  }
}

// ---------------------------------------------------------------------------
// UC-09, UC-11, Brief (read-only), Laporan Saya, Riwayat
// ---------------------------------------------------------------------------

const statusBodySchema = z.object({
  status: z.enum(['TODO', 'IN_PROGRESS', 'REVIEW', 'REVISION', 'COMPLETED'], { message: 'Status tidak valid' }),
})

/** PATCH /api/freelancer-portal/tasks/:id/status — UC-09. */
export const updateMyTaskStatus = handler('memperbarui status tugas', async (req, res) => {
  const me = currentUser(req)
  const taskId = uuidParam(req, 'id', 'ID task')
  const { status } = parseBody(statusBodySchema, req.body)

  const assignment = await prisma.taskAssignment.findFirst({
    where: { taskId, userId: me.id, status: { in: ['ACTIVE', 'TAKEN_OVER'] } },
    orderBy: { assignedAt: 'desc' },
    select: { status: true, task: { select: { status: true } } },
  })
  if (!assignment) throw new HttpError(404, 'Task tidak ditemukan atau bukan tugas Anda')
  if (assignment.status === 'TAKEN_OVER') {
    throw new HttpError(409, 'Tugas ini sudah dialihkan. Perubahan status tidak dapat dilakukan.')
  }

  if (status === 'REVIEW') {
    // UC-09: "Menunggu Review" requires a draft — remind to upload first.
    throw new HttpError(409, 'Unggah draf terlebih dahulu sebelum mengirim ke Menunggu Review', {
      code: 'DRAFT_REQUIRED',
    })
  }
  const check = checkManualTransition(assignment.task.status, status)
  if (!check.ok) throw new HttpError(409, check.message)

  const task = await prisma.$transaction((tx) =>
    changeTaskStatus(tx, { taskId, from: assignment.task.status, to: status, byId: me.id }),
  )
  res.json({ success: true, message: 'Status tugas diperbarui', data: task })
})

const helpSchema = z.object({
  category: z.enum(['TIME', 'MATERIAL', 'BRIEF_UNCLEAR', 'OTHER'], { message: 'Kategori bantuan tidak valid' }),
  message: z.string().trim().min(1, 'Keterangan wajib diisi').max(1000, 'Keterangan maksimal 1000 karakter'),
})

const HELP_LABEL: Record<string, string> = {
  TIME: 'Waktu',
  MATERIAL: 'Bahan/footage',
  BRIEF_UNCLEAR: 'Brief kurang jelas',
  OTHER: 'Lainnya',
}

/** POST /api/freelancer-portal/tasks/:id/help — UC-11 Butuh Bantuan. */
export const createHelpRequest = handler('mengirim permintaan bantuan', async (req, res) => {
  const me = currentUser(req)
  const taskId = uuidParam(req, 'id', 'ID task')
  const input = parseBody(helpSchema, req.body)
  const assignment = await prisma.taskAssignment.findFirst({
    where: { taskId, userId: me.id, status: 'ACTIVE' },
    select: { task: { select: { title: true, status: true } } },
  })
  if (!assignment) throw new HttpError(404, 'Task tidak ditemukan atau bukan tugas Anda')
  if (assignment.task.status === 'COMPLETED') throw new HttpError(409, 'Tugas sudah selesai')

  const open = await prisma.helpRequest.findFirst({
    where: { taskId, requestedById: me.id, status: 'OPEN' },
    select: { id: true },
  })
  if (open) throw new HttpError(409, 'Masih ada permintaan bantuan yang terbuka untuk tugas ini')

  const help = await prisma.$transaction(async (tx) => {
    const created = await tx.helpRequest.create({
      data: { taskId, requestedById: me.id, category: input.category, message: input.message },
    })
    await tx.escalation.create({ data: { taskId, type: 'HELP_REQUEST', helpRequestId: created.id } })
    await notifyRoles(tx, ['FOUNDER', 'MANAGEMENT'], {
      type: 'HELP_REQUEST',
      title: 'Butuh bantuan',
      message: `${HELP_LABEL[input.category]} — "${assignment.task.title}": ${input.message}`,
      taskId,
    })
    return created
  })
  res.status(201).json({ success: true, message: 'Permintaan bantuan terkirim', data: help })
})

/** DELETE /api/freelancer-portal/help/:id — UC-11 cabut; history is kept (CANCELLED). */
export const cancelHelpRequest = handler('mencabut permintaan bantuan', async (req, res) => {
  const me = currentUser(req)
  const id = uuidParam(req, 'id', 'ID permintaan')
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.helpRequest.updateMany({
      where: { id, requestedById: me.id, status: 'OPEN' },
      data: { status: 'CANCELLED', resolvedAt: new Date() },
    })
    if (updated.count === 0) return false
    await tx.escalation.updateMany({
      where: { helpRequestId: id, status: 'OPEN' },
      data: { status: 'DISMISSED', resolvedAt: new Date(), note: 'Dicabut oleh freelancer' },
    })
    return true
  })
  if (!result) throw new HttpError(404, 'Permintaan bantuan tidak ditemukan atau sudah ditutup')
  res.json({ success: true, message: 'Permintaan bantuan dicabut' })
})

/** GET /api/freelancer-portal/help — own help requests (open and history). */
export const listMyHelpRequests = handler('mengambil permintaan bantuan', async (req, res) => {
  const me = currentUser(req)
  const data = await prisma.helpRequest.findMany({
    where: { requestedById: me.id },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: { task: { select: { id: true, title: true } } },
  })
  res.json({ success: true, data })
})

/** GET /api/freelancer-portal/briefs — UC-04 read-only, projects of assigned tasks. */
export const listMyBriefs = handler('mengambil brief', async (req, res) => {
  const me = currentUser(req)
  const data = await prisma.brief.findMany({
    where: {
      OR: [
        { tasks: { some: { assignments: { some: { userId: me.id, status: 'ACTIVE' } } } } },
        { project: { tasks: { some: { assignments: { some: { userId: me.id, status: 'ACTIVE' } } } } } },
      ],
    },
    orderBy: { updatedAt: 'desc' },
    include: {
      project: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true } },
      tasks: {
        where: { assignments: { some: { userId: me.id, status: 'ACTIVE' } } },
        select: { id: true, title: true, status: true, deadline: true },
      },
    },
  })
  res.json({ success: true, data })
})

function rangeFromQuery(req: { query: Record<string, unknown> }) {
  const now = new Date()
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(now.getFullYear(), now.getMonth(), 1)
  const to = req.query.to ? new Date(String(req.query.to)) : now
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    throw new HttpError(400, 'Rentang tanggal tidak valid')
  }
  return { from, to }
}

/** GET /api/freelancer-portal/report — Laporan Saya (Figma FR). */
export const myReport = handler('mengambil laporan', async (req, res) => {
  const me = currentUser(req)
  const { from, to } = rangeFromQuery(req)
  const approved = await prisma.submission.findMany({
    where: { submittedById: me.id, status: 'APPROVED', reviewedAt: { gte: from, lte: to } },
    select: {
      reviewedAt: true,
      task: { select: { id: true, title: true, deadline: true, revisionCount: true, contentType: true } },
    },
  })
  const [activeCount, revisionsRequested] = await Promise.all([
    prisma.task.count({
      where: { status: { not: 'COMPLETED' }, assignments: { some: { userId: me.id, status: 'ACTIVE' } } },
    }),
    prisma.revision.count({ where: { submission: { submittedById: me.id }, createdAt: { gte: from, lte: to } } }),
  ])
  const onTime = approved.filter((a) => !a.task.deadline || (a.reviewedAt && a.reviewedAt <= a.task.deadline)).length
  const byContentType: Record<string, number> = {}
  for (const a of approved) {
    const key = a.task.contentType ?? 'LAINNYA'
    byContentType[key] = (byContentType[key] ?? 0) + 1
  }
  res.json({
    success: true,
    data: {
      period: { from, to },
      completed: approved.length,
      onTime,
      late: approved.length - onTime,
      active: activeCount,
      revisionsRequested,
      avgRevisions: approved.length
        ? Math.round((approved.reduce((s, a) => s + a.task.revisionCount, 0) / approved.length) * 10) / 10
        : 0,
      byContentType,
      tasks: approved.map((a) => ({ ...a.task, completedAt: a.reviewedAt })),
    },
  })
})

/** GET /api/freelancer-portal/history — Riwayat Tugas (completed or handed over). */
export const myHistory = handler('mengambil riwayat tugas', async (req, res) => {
  const me = currentUser(req)
  const tasks = await prisma.task.findMany({
    where: {
      assignments: { some: { userId: me.id } },
      OR: [
        { status: 'COMPLETED' },
        { assignments: { some: { userId: me.id, status: { in: ['TAKEN_OVER', 'REMOVED'] } } } },
      ],
    },
    orderBy: { updatedAt: 'desc' },
    take: 200,
    select: {
      id: true,
      title: true,
      status: true,
      deadline: true,
      revisionCount: true,
      contentType: true,
      updatedAt: true,
      takenOverAt: true,
      project: { select: { id: true, name: true } },
      assignments: { where: { userId: me.id }, select: { status: true, removedAt: true } },
      statusHistory: {
        orderBy: { changedAt: 'desc' },
        take: 20,
        select: { fromStatus: true, toStatus: true, changedAt: true, note: true },
      },
    },
  })
  res.json({ success: true, data: tasks })
})
