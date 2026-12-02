import type { Prisma } from '@prisma/client'
import prisma from '../config/prisma'
import { currentUser, handler, HttpError, UUID_RE } from '../lib/http'
import { getSettings } from '../domain/settings'
import { taskFlags } from '../domain/task-flags'

const MAX_RANGE_DAYS = 120

/**
 * GET /api/calendar?from=&to=&projectId= — UC-08 Kalender Tenggat.
 * Every role; a Freelancer only sees their own tasks. Each event carries a
 * deadlineState (SAFE / NEAR / CRITICAL / OVERDUE) for its colour.
 */
export const getCalendar = handler('mengambil kalender', async (req, res) => {
  const me = currentUser(req)
  const now = new Date()
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(now.getFullYear(), now.getMonth(), 1)
  const to = req.query.to ? new Date(String(req.query.to)) : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59)
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    throw new HttpError(400, 'Rentang tanggal tidak valid')
  }
  if ((to.getTime() - from.getTime()) / 86400000 > MAX_RANGE_DAYS) {
    throw new HttpError(400, `Rentang maksimal ${MAX_RANGE_DAYS} hari`)
  }
  const projectId = String(req.query.projectId ?? '').trim()
  if (projectId && !UUID_RE.test(projectId)) throw new HttpError(400, 'ID proyek tidak valid')

  const where: Prisma.TaskWhereInput = {
    OR: [{ deadline: { gte: from, lte: to } }, { scheduledPostAt: { gte: from, lte: to } }],
    ...(projectId && { projectId }),
    ...(me.role === 'FREELANCER' && { assignments: { some: { userId: me.id, status: 'ACTIVE' } } }),
  }
  const [tasks, settings] = await Promise.all([
    prisma.task.findMany({
      where,
      orderBy: { deadline: 'asc' },
      take: 1000,
      include: {
        project: { select: { id: true, name: true } },
        assignments: {
          where: { status: 'ACTIVE' },
          orderBy: { assignedAt: 'asc' },
          select: { user: { select: { id: true, name: true } } },
        },
        helpRequests: { where: { status: 'OPEN' }, select: { status: true } },
      },
    }),
    getSettings(),
  ])

  const events = tasks.flatMap((task) => {
    const flags = taskFlags(task, settings, now)
    const base = {
      taskId: task.id,
      title: task.title,
      status: task.status,
      contentType: task.contentType,
      project: task.project,
      primaryAssignee: task.assignments[0]?.user ?? null,
      deadlineState: flags.deadlineState,
      flags,
    }
    const list = []
    if (task.deadline && task.deadline >= from && task.deadline <= to) {
      list.push({ ...base, kind: 'DEADLINE' as const, date: task.deadline })
    }
    if (task.scheduledPostAt && task.scheduledPostAt >= from && task.scheduledPostAt <= to) {
      list.push({ ...base, kind: 'POSTING' as const, date: task.scheduledPostAt })
    }
    return list
  })

  res.json({ success: true, data: events, range: { from, to } })
})
