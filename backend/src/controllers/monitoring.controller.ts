import type { Prisma, TaskStatus } from '@prisma/client'
import prisma from '../config/prisma'
import { currentUser, handler, HttpError, UUID_RE } from '../lib/http'
import { getSettings, noUpdateCutoff } from '../domain/settings'
import { taskFlags } from '../domain/task-flags'

const STATUSES: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'REVIEW', 'REVISION', 'COMPLETED']

function optionalUuid(value: unknown, label: string): string | undefined {
  const v = String(value ?? '').trim()
  if (!v) return undefined
  if (!UUID_RE.test(v)) throw new HttpError(400, `${label} tidak valid`)
  return v
}

/**
 * GET /api/monitoring/tasks — UC-06 Kanban for Founder/Manager.
 * Filters: projectId, branchId, assigneeId, status, flag
 * (atRisk | noUpdate | help | takenOver | revision | revisionExcess), search.
 */
export const getMonitoringTasks = handler('mengambil data pemantauan task', async (req, res) => {
  currentUser(req)
  const settings = await getSettings()
  const now = new Date()
  const page = Math.min(100000, Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1))
  const limit = Math.min(200, Math.max(1, Number.parseInt(String(req.query.limit ?? '100'), 10) || 100))
  const search = String(req.query.search ?? '').trim().slice(0, 100)
  const status = String(req.query.status ?? '').toUpperCase()
  const flag = String(req.query.flag ?? '')
  const projectId = optionalUuid(req.query.projectId, 'ID proyek')
  const branchId = optionalUuid(req.query.branchId, 'ID cabang')
  const assigneeId = optionalUuid(req.query.assigneeId, 'ID penanggung jawab')

  if (status && !STATUSES.includes(status as TaskStatus)) throw new HttpError(400, 'Status task tidak valid')

  const baseWhere: Prisma.TaskWhereInput = { project: { status: 'ACTIVE' } }
  const and: Prisma.TaskWhereInput[] = [baseWhere]
  if (status) and.push({ status: status as TaskStatus })
  if (projectId) and.push({ projectId })
  if (branchId) and.push({ project: { branchId } })
  if (assigneeId) and.push({ assignments: { some: { userId: assigneeId, status: 'ACTIVE' } } })
  if (search) {
    and.push({
      OR: [
        { title: { contains: search, mode: 'insensitive' } },
        { project: { name: { contains: search, mode: 'insensitive' } } },
        { assignments: { some: { status: 'ACTIVE', user: { name: { contains: search, mode: 'insensitive' } } } } },
      ],
    })
  }
  const notDone: Prisma.TaskWhereInput = { status: { not: 'COMPLETED' } }
  switch (flag) {
    case '':
      break
    case 'help':
      and.push({ helpRequests: { some: { status: 'OPEN' } } })
      break
    case 'takenOver':
      and.push({ takenOverAt: { not: null } })
      break
    case 'revision':
      and.push({ status: 'REVISION' })
      break
    case 'revisionExcess':
      and.push({ revisionCount: { gt: 4 } })
      break
    case 'noUpdate':
      and.push(notDone, { status: { not: 'REVIEW' } }, { statusUpdatedAt: { lt: noUpdateCutoff(settings, now) } })
      break
    case 'atRisk': {
      const critical = new Date(now.getTime() + settings.criticalDeadlineDays * 86400000)
      and.push(notDone, {
        OR: [{ atRiskAt: { not: null } }, { status: { not: 'REVIEW' }, deadline: { lte: critical } }],
      })
      break
    }
    default:
      throw new HttpError(400, 'Filter tidak valid')
  }
  const where: Prisma.TaskWhereInput = { AND: and }

  const [tasks, total, statusGroups, projects, branches, assignees] = await Promise.all([
    prisma.task.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        project: {
          select: { id: true, name: true, client: { select: { name: true } }, branch: { select: { id: true, name: true } } },
        },
        assignments: {
          where: { status: 'ACTIVE' },
          orderBy: { assignedAt: 'asc' },
          include: { user: { select: { id: true, name: true, role: true, specialization: true } } },
        },
        helpRequests: { where: { status: 'OPEN' }, select: { id: true, status: true, category: true, message: true } },
      },
      orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
    }),
    prisma.task.count({ where }),
    prisma.task.groupBy({ by: ['status'], where: baseWhere, _count: { _all: true } }),
    prisma.project.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.branch.findMany({
      where: { projects: { some: { status: 'ACTIVE' } } },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    }),
    prisma.user.findMany({
      where: { isActive: true, assignments: { some: { status: 'ACTIVE' } } },
      select: { id: true, name: true, role: true },
      orderBy: { name: 'asc' },
    }),
  ])

  const data = tasks.map((task) => {
    const people = task.assignments.map((a) => a.user)
    return {
      id: task.id,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      contentType: task.contentType,
      deadline: task.deadline,
      scheduledPostAt: task.scheduledPostAt,
      revisionCount: task.revisionCount,
      project: {
        id: task.project.id,
        name: task.project.name,
        client: task.project.client.name,
        branch: task.project.branch,
      },
      // UC-06/keputusan 9: data keeps many assignees, UI shows the primary one.
      primaryAssignee: people[0] ?? null,
      freelancers: people,
      helpRequests: task.helpRequests,
      hasOpenHelpRequest: task.helpRequests.length > 0,
      flags: taskFlags(task, settings, now),
    }
  })

  const counts = Object.fromEntries(statusGroups.map((g) => [g.status, g._count._all]))
  res.json({
    success: true,
    data,
    filters: { projects, branches, assignees },
    branches,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    stats: {
      total: statusGroups.reduce((s, g) => s + g._count._all, 0),
      status: {
        TODO: counts.TODO ?? 0,
        IN_PROGRESS: counts.IN_PROGRESS ?? 0,
        REVIEW: counts.REVIEW ?? 0,
        REVISION: counts.REVISION ?? 0,
        COMPLETED: counts.COMPLETED ?? 0,
      },
      columns: {
        TODO: counts.TODO ?? 0,
        IN_PROGRESS: (counts.IN_PROGRESS ?? 0) + (counts.REVISION ?? 0),
        REVIEW: counts.REVIEW ?? 0,
        COMPLETED: counts.COMPLETED ?? 0,
      },
    },
  })
})
