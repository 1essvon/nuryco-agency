import type { Request, Response } from 'express'
import prisma from '../config/prisma'
import { Prisma, TaskStatus, TaskPriority } from '@prisma/client'
import { z } from 'zod'
import { currentUser, handler, HttpError, parseBody, startOfToday, UUID_RE, uuidParam } from '../lib/http'
import { getSettings } from '../domain/settings'
import { taskFlags } from '../domain/task-flags'
import { rescheduleReminders } from '../domain/deadline-scheduler'
import { notifyUsers } from '../domain/notify'
import { performTakeover } from '../domain/takeover'
import { checkManualTransition } from '../domain/task-status'
import { changeTaskStatus } from '../domain/task-events'

const taskStatuses = ['TODO', 'IN_PROGRESS', 'REVIEW', 'REVISION', 'COMPLETED']
const taskPriorities = ['LOW', 'MEDIUM', 'HIGH', 'URGENT']

async function validateFreelancers(freelancerIds: string[]) {
  const freelancers = await prisma.user.findMany({
    where: {
      id: { in: freelancerIds },
      role: 'FREELANCER',
      isActive: true,
    },
    select: { id: true },
  })

  return freelancers.length === freelancerIds.length
}

export async function getTasks(req: Request, res: Response) {
  try {

    const requestedPage = Number.parseInt(String(req.query.page ?? '1'), 10) || 1
    const page = Math.min(100000, Math.max(1, requestedPage))
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(String(req.query.limit ?? '10'), 10) || 10),
    )
    const search = String(req.query.search ?? '').trim()
    const status = String(req.query.status ?? '').trim()
    const priority = String(req.query.priority ?? '').trim()
    const projectId = String(req.query.projectId ?? '').trim()

    if (projectId && !UUID_RE.test(projectId)) {
      return res.status(400).json({ success: false, message: 'ID proyek tidak valid' })
    }

    if (status && !taskStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status task tidak valid',
      })
    }

    if (priority && !taskPriorities.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: 'Prioritas task tidak valid',
      })
    }

    const where = {
      ...(projectId ? { projectId } : {}),
      ...(status ? { status: status as TaskStatus } : {}),
      ...(priority ? { priority: priority as TaskPriority } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: 'insensitive' as const } },
              { project: { name: { contains: search, mode: 'insensitive' as const } } },
              {
                assignments: {
                  some: {
                    status: 'ACTIVE' as const,
                    user: { name: { contains: search, mode: 'insensitive' as const } },
                  },
                },
              },
            ],
          }
        : {}),
    }

    const skip = (page - 1) * limit

    const [tasks, total, statusCounts] = await Promise.all([
      prisma.task.findMany({
        where,
        include: {
          project: {
            select: {
              id: true,
              name: true,
              status: true,
              client: {
                select: {
                  id: true,
                  name: true,
                },
              },
              branch: { select: { id: true, name: true } },
            },
          },
          brief: { select: { id: true, title: true } },
          createdBy: {
            select: {
              id: true,
              name: true,
            },
          },
          assignments: {
            where: { status: 'ACTIVE' },
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
            },
          },
          _count: {
            select: {
              submissions: true,
              assets: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.task.count({ where }),
      prisma.task.groupBy({
        by: ['status'],
        _count: { status: true },
      }),
    ])

    const stats = {
      total: 0,
      todo: 0,
      inProgress: 0,
      review: 0,
      revision: 0,
      completed: 0,
    }

    for (const item of statusCounts) {
      stats.total += item._count.status

      if (item.status === 'TODO') stats.todo = item._count.status
      if (item.status === 'IN_PROGRESS') stats.inProgress = item._count.status
      if (item.status === 'REVIEW') stats.review = item._count.status
      if (item.status === 'REVISION') stats.revision = item._count.status
      if (item.status === 'COMPLETED') stats.completed = item._count.status
    }

    return res.status(200).json({
      success: true,
      data: tasks,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      stats,
    })
  } catch (error) {
    console.error('Get tasks error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data task',
    })
  }
}

const taskInputSchema = z.object({
  title: z.string().trim().min(1, 'Judul tugas wajib diisi').max(200, 'Judul maksimal 200 karakter'),
  description: z.string().max(5000, 'Deskripsi maksimal 5000 karakter').nullish(),
  projectId: z.string().regex(UUID_RE, 'ID proyek tidak valid'),
  briefId: z.string().regex(UUID_RE, 'ID brief tidak valid').nullish(),
  freelancerIds: z.array(z.string().regex(UUID_RE, 'ID freelancer tidak valid')).max(50).default([]),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'], { message: 'Prioritas task tidak valid' }).default('MEDIUM'),
  contentType: z.enum(['SCRIPT', 'DESIGN', 'VIDEO', 'PHOTO'], { message: 'Jenis konten tidak valid' }).nullish(),
  platform: z.string().trim().max(60).nullish(),
  format: z.string().trim().max(60).nullish(),
  deadline: z.string().max(100).nullish(),
  scheduledPostAt: z.string().max(100).nullish(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'REVIEW', 'REVISION', 'COMPLETED'], { message: 'Status task tidak valid' }).optional(),
})

function parseDate(value: string | null | undefined, label: string): Date | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) throw new HttpError(400, `${label} tidak valid`)
  return d
}

/** UC-05: tenggat tidak boleh sebelum hari ini. */
function assertNotBeforeToday(deadline: Date | null | undefined) {
  if (deadline && deadline.getTime() < startOfToday().getTime()) {
    throw new HttpError(400, 'Tenggat tidak boleh sebelum hari ini')
  }
}

async function assertBriefInProject(briefId: string | null | undefined, projectId: string) {
  if (!briefId) return
  const brief = await prisma.brief.findUnique({ where: { id: briefId }, select: { projectId: true } })
  if (!brief || brief.projectId !== projectId) {
    throw new HttpError(400, 'Brief tidak ditemukan pada proyek ini')
  }
}

const taskDetailInclude = {
  project: {
    select: {
      id: true,
      name: true,
      client: { select: { id: true, name: true } },
      branch: { select: { id: true, name: true } },
    },
  },
  brief: { select: { id: true, title: true, content: true } },
  createdBy: { select: { id: true, name: true } },
  assignments: {
    orderBy: { assignedAt: 'asc' as const },
    include: { user: { select: { id: true, name: true, email: true, role: true, specialization: true } } },
  },
  submissions: {
    orderBy: { submittedAt: 'desc' as const },
    include: {
      submittedBy: { select: { id: true, name: true } },
      reviewedBy: { select: { id: true, name: true } },
      revisions: {
        orderBy: { createdAt: 'desc' as const },
        include: { reviewer: { select: { id: true, name: true } } },
      },
    },
  },
  assets: true,
  helpRequests: {
    orderBy: { createdAt: 'desc' as const },
    include: { requestedBy: { select: { id: true, name: true } }, resolvedBy: { select: { id: true, name: true } } },
  },
  takeovers: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      requestedBy: { select: { id: true, name: true } },
      fromUser: { select: { id: true, name: true } },
      targetUser: { select: { id: true, name: true, role: true } },
    },
  },
  statusHistory: {
    orderBy: { changedAt: 'desc' as const },
    include: { changedBy: { select: { id: true, name: true } } },
  },
  comments: {
    orderBy: { createdAt: 'asc' as const },
    include: { author: { select: { id: true, name: true, role: true } } },
  },
  // UC-10: notifications sent about this task show up in its history.
  notifications: {
    orderBy: { createdAt: 'desc' as const },
    take: 50,
    select: { id: true, type: true, title: true, createdAt: true, user: { select: { id: true, name: true } } },
  },
} satisfies Prisma.TaskInclude

/** GET /api/tasks/:id — Detail Tugas (FH-04) with comments, history and takeover log. */
export const getTaskById = handler('mengambil detail task', async (req, res) => {
  const id = uuidParam(req, 'id', 'ID task')
  const task = await prisma.task.findUnique({ where: { id }, include: taskDetailInclude })
  if (!task) throw new HttpError(404, 'Task tidak ditemukan')
  const settings = await getSettings()
  res.json({
    success: true,
    data: {
      ...task,
      activeAssignments: task.assignments.filter((a) => a.status === 'ACTIVE'),
      flags: taskFlags(task, settings),
    },
  })
})

/** POST /api/tasks — UC-05 Assign Task. */
export const createTask = handler('membuat task', async (req, res) => {
  const me = currentUser(req)
  const input = parseBody(taskInputSchema, req.body)
  const deadline = parseDate(input.deadline, 'Deadline')
  const scheduledPostAt = parseDate(input.scheduledPostAt, 'Jadwal posting')
  assertNotBeforeToday(deadline)

  const project = await prisma.project.findUnique({ where: { id: input.projectId }, select: { id: true, status: true } })
  if (!project) throw new HttpError(404, 'Project tidak ditemukan')
  if (project.status === 'ARCHIVED') throw new HttpError(409, 'Proyek sudah diarsipkan')
  await assertBriefInProject(input.briefId, input.projectId)

  const freelancerIds = [...new Set(input.freelancerIds)]
  if (!(await validateFreelancers(freelancerIds))) {
    throw new HttpError(400, 'Freelancer tidak valid atau sudah nonaktif')
  }

  const task = await prisma.$transaction(async (tx) => {
    const created = await tx.task.create({
      data: {
        title: input.title,
        description: input.description?.trim() || null,
        projectId: input.projectId,
        briefId: input.briefId ?? null,
        createdById: me.id,
        priority: input.priority,
        contentType: input.contentType ?? null,
        platform: input.platform || null,
        format: input.format || null,
        deadline: deadline ?? null,
        scheduledPostAt: scheduledPostAt ?? null,
        assignments: { create: freelancerIds.map((userId) => ({ userId, status: 'ACTIVE' as const })) },
      },
      include: {
        project: { select: { id: true, name: true } },
        assignments: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
    })
    await tx.taskStatusHistory.create({
      data: { taskId: created.id, fromStatus: null, toStatus: 'TODO', changedById: me.id, note: 'Tugas dibuat' },
    })
    // UC-05 -> UC-10: schedule H-7/H-3/H-1 reminders and notify assignees.
    await rescheduleReminders(tx, created.id)
    await notifyUsers(tx, freelancerIds, {
      type: 'TASK_ASSIGNED',
      title: 'Tugas baru',
      message: `Anda ditugaskan: "${created.title}"`,
      taskId: created.id,
    })
    return created
  })

  res.status(201).json({ success: true, message: 'Task berhasil dibuat', data: task })
})

/** PUT /api/tasks/:id — edit task; status only through allowed manual transitions. */
export const updateTask = handler('memperbarui task', async (req, res) => {
  const me = currentUser(req)
  const id = uuidParam(req, 'id', 'ID task')
  const input = parseBody(taskInputSchema.partial(), req.body)

  const existing = await prisma.task.findUnique({
    where: { id },
    select: { id: true, status: true, projectId: true, deadline: true, title: true },
  })
  if (!existing) throw new HttpError(404, 'Task tidak ditemukan')

  const statusChanged = input.status !== undefined && input.status !== existing.status
  if (statusChanged) {
    const transition = checkManualTransition(existing.status, input.status as TaskStatus)
    if (!transition.ok) throw new HttpError(409, transition.message)
  }

  const deadline = parseDate(input.deadline, 'Deadline')
  const deadlineChanged =
    deadline !== undefined && (deadline?.getTime() ?? null) !== (existing.deadline?.getTime() ?? null)
  if (deadlineChanged) assertNotBeforeToday(deadline)
  const scheduledPostAt = parseDate(input.scheduledPostAt, 'Jadwal posting')

  const projectId = input.projectId ?? existing.projectId
  if (input.projectId !== undefined && input.projectId !== existing.projectId) {
    const project = await prisma.project.findUnique({ where: { id: input.projectId }, select: { id: true } })
    if (!project) throw new HttpError(404, 'Project tidak ditemukan')
  }
  if (input.briefId !== undefined) await assertBriefInProject(input.briefId, projectId)

  let freelancerIds: string[] | undefined
  if (req.body?.freelancerIds !== undefined) {
    freelancerIds = [...new Set(input.freelancerIds ?? [])]
    if (!(await validateFreelancers(freelancerIds))) {
      throw new HttpError(400, 'Freelancer tidak valid atau sudah nonaktif')
    }
  }

  const task = await prisma.$transaction(async (tx) => {
    let addedIds: string[] = []
    if (freelancerIds !== undefined) {
      const current = await tx.taskAssignment.findMany({ where: { taskId: id, status: 'ACTIVE' }, select: { userId: true } })
      const currentIds = current.map((a) => a.userId)
      const removedIds = currentIds.filter((u) => !freelancerIds!.includes(u))
      addedIds = freelancerIds.filter((u) => !currentIds.includes(u))
      if (removedIds.length > 0) {
        await tx.taskAssignment.updateMany({
          where: { taskId: id, userId: { in: removedIds }, status: 'ACTIVE' },
          data: { status: 'REMOVED', removedAt: new Date() },
        })
      }
      if (addedIds.length > 0) {
        await tx.taskAssignment.createMany({
          data: addedIds.map((userId) => ({ taskId: id, userId, status: 'ACTIVE' as const })),
        })
      }
    }

    if (statusChanged) {
      await changeTaskStatus(tx, { taskId: id, from: existing.status, to: input.status as TaskStatus, byId: me.id })
    }

    const updated = await tx.task.update({
      where: { id },
      data: {
        ...(input.title !== undefined && { title: input.title }),
        ...(input.description !== undefined && { description: input.description?.trim() || null }),
        ...(input.projectId !== undefined && { projectId: input.projectId }),
        ...(input.briefId !== undefined && { briefId: input.briefId }),
        ...(input.priority !== undefined && req.body?.priority !== undefined && { priority: input.priority }),
        ...(input.contentType !== undefined && { contentType: input.contentType }),
        ...(input.platform !== undefined && { platform: input.platform || null }),
        ...(input.format !== undefined && { format: input.format || null }),
        ...(deadline !== undefined && { deadline }),
        ...(scheduledPostAt !== undefined && { scheduledPostAt }),
      },
      include: {
        project: { select: { id: true, name: true } },
        assignments: {
          where: { status: 'ACTIVE' },
          include: { user: { select: { id: true, name: true, email: true } } },
        },
      },
    })

    // UC-10: deadline or assignee change => recompute the reminder schedule.
    if (deadlineChanged || freelancerIds !== undefined) await rescheduleReminders(tx, id)
    if (addedIds.length > 0) {
      await notifyUsers(tx, addedIds, {
        type: 'TASK_ASSIGNED',
        title: 'Tugas baru',
        message: `Anda ditugaskan: "${updated.title}"`,
        taskId: id,
      })
    }
    return updated
  })

  res.json({ success: true, message: 'Task berhasil diperbarui', data: task })
})

const takeoverSchema = z.object({
  newOwnerId: z.string().regex(UUID_RE, 'Penanggung jawab baru tidak valid'),
  reason: z.string().trim().min(1, 'Alasan pengalihan wajib diisi').max(500),
  confirm: z.literal(true, { message: 'Konfirmasi pengalihan diperlukan' }),
})

/** POST /api/tasks/:id/takeover — UC-12. */
export const takeoverTask = handler('mengalihkan task', async (req, res) => {
  const me = currentUser(req)
  const id = uuidParam(req, 'id', 'ID task')
  const input = parseBody(takeoverSchema, req.body)
  const takeover = await performTakeover({
    taskId: id,
    actorId: me.id,
    newOwnerId: input.newOwnerId,
    reason: input.reason,
    requireTrouble: true,
  })
  res.json({ success: true, message: 'Tugas berhasil dialihkan', data: takeover })
})

/** PATCH /api/tasks/:id/posted — mark content as posted (Figma "posting"). */
export const markTaskPosted = handler('menandai posting', async (req, res) => {
  const id = uuidParam(req, 'id', 'ID task')
  const posted = parseBody(z.object({ posted: z.boolean().default(true) }), req.body).posted
  const task = await prisma.task.findUnique({ where: { id }, select: { status: true } })
  if (!task) throw new HttpError(404, 'Task tidak ditemukan')
  if (posted && task.status !== 'COMPLETED') throw new HttpError(409, 'Hanya tugas yang sudah Selesai yang dapat diposting')
  const updated = await prisma.task.update({ where: { id }, data: { postedAt: posted ? new Date() : null } })
  res.json({ success: true, message: posted ? 'Ditandai sudah diposting' : 'Tanda posting dibatalkan', data: updated })
})

/** Can this user see/comment on the task? Founder/Manager: all; Freelancer: own. */
export async function assertTaskAccess(userId: string, role: string, taskId: string) {
  if (role !== 'FREELANCER') {
    const exists = await prisma.task.findUnique({ where: { id: taskId }, select: { id: true } })
    if (!exists) throw new HttpError(404, 'Task tidak ditemukan')
    return
  }
  const assignment = await prisma.taskAssignment.findFirst({
    where: { taskId, userId, status: { in: ['ACTIVE', 'TAKEN_OVER'] } },
    select: { id: true },
  })
  if (!assignment) throw new HttpError(404, 'Task tidak ditemukan atau bukan tugas Anda')
}

/** GET /api/tasks/:id/comments — all roles (Freelancer: own tasks). */
export const listComments = handler('mengambil komentar', async (req, res) => {
  const me = currentUser(req)
  const id = uuidParam(req, 'id', 'ID task')
  await assertTaskAccess(me.id, me.role, id)
  const comments = await prisma.taskComment.findMany({
    where: { taskId: id },
    orderBy: { createdAt: 'asc' },
    include: { author: { select: { id: true, name: true, role: true } } },
  })
  res.json({ success: true, data: comments })
})

/** POST /api/tasks/:id/comments */
export const addComment = handler('menambahkan komentar', async (req, res) => {
  const me = currentUser(req)
  const id = uuidParam(req, 'id', 'ID task')
  const { content } = parseBody(
    z.object({ content: z.string().trim().min(1, 'Komentar wajib diisi').max(2000, 'Komentar maksimal 2000 karakter') }),
    req.body,
  )
  await assertTaskAccess(me.id, me.role, id)
  const comment = await prisma.taskComment.create({
    data: { taskId: id, authorId: me.id, content },
    include: { author: { select: { id: true, name: true, role: true } } },
  })
  res.status(201).json({ success: true, data: comment })
})

export async function deleteTask(req: Request, res: Response) {
  try {

    const id = String(req.params.id)
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    if (!uuidRegex.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'ID task tidak valid',
      })
    }

    const result = await prisma.$transaction(async (tx) => {
      const task = await tx.task.findUnique({
        where: { id },
        select: { id: true },
      })

      if (!task) return 'NOT_FOUND'

      const [submissionCount, helpRequestCount, takeoverCount, assignmentCount] =
        await Promise.all([
          tx.submission.count({ where: { taskId: id } }),
          tx.helpRequest.count({ where: { taskId: id } }),
          tx.takeover.count({ where: { taskId: id } }),
          tx.taskAssignment.count({ where: { taskId: id } }),
        ])

      if (
        submissionCount > 0 ||
        helpRequestCount > 0 ||
        takeoverCount > 0 ||
        assignmentCount > 0
      ) {
        return 'HAS_HISTORY'
      }

      await tx.task.delete({ where: { id } })
      return 'DELETED'
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    if (result === 'NOT_FOUND') {
      return res.status(404).json({
        success: false,
        message: 'Task tidak ditemukan',
      })
    }

    if (result === 'HAS_HISTORY') {
      return res.status(409).json({
        success: false,
        message: 'Task tidak dapat dihapus karena memiliki riwayat assignment, submission, permintaan bantuan, atau takeover',
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Task berhasil dihapus',
    })
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2034'
    ) {
      return res.status(409).json({
        success: false,
        message: 'Task berubah saat penghapusan. Muat ulang lalu coba kembali.',
      })
    }

    console.error('Delete task error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal menghapus task',
    })
  }
}
