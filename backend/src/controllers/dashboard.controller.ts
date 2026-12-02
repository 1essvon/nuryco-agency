import type { Request, Response } from 'express'
import prisma from '../config/prisma'
import { getSettings, noUpdateCutoff } from '../domain/settings'

export async function getDashboardSummary(
  _req: Request,
  res: Response,
) {
  try {
    const [
      totalProjects,
      activeProjects,
      completedProjects,
      projects,
    ] = await Promise.all([
      prisma.project.count(),

      prisma.project.count({
        where: {
          status: 'ACTIVE',
        },
      }),

      prisma.project.count({
        where: {
          status: 'COMPLETED',
        },
      }),

      prisma.project.findMany({
        where: {
          status: 'ACTIVE',
        },
        include: {
          client: {
            select: {
              name: true,
            },
          },
          branch: { select: { name: true } },
          tasks: {
            select: {
              id: true,
              title: true,
              status: true,
              deadline: true,
              helpRequests: {
                where: {
                  status: 'OPEN',
                },
                select: {
                  id: true,
                },
              },
              assignments: {
                where: { status: 'ACTIVE', user: { role: 'FREELANCER' } },
                select: { user: { select: { id: true, name: true } } },
              },
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
    ])

    const now = new Date()
    const settings = await getSettings()
    const active = { project: { status: 'ACTIVE' as const } }
    const notDone = { status: { notIn: ['COMPLETED' as const] } }
    const critical = new Date(now.getTime() + settings.criticalDeadlineDays * 86400000)

    // UC-07: counts per status and the three alert counters. Each number is
    // a link target for the Kanban filter of the same name.
    const [statusGroups, atRisk, noUpdate, helpNeeded, revisionExcess] = await Promise.all([
      prisma.task.groupBy({ by: ['status'], where: active, _count: { _all: true } }),
      prisma.task.count({
        where: {
          ...active,
          ...notDone,
          OR: [{ atRiskAt: { not: null } }, { status: { not: 'REVIEW' }, deadline: { lte: critical } }],
        },
      }),
      settings.noUpdateDetection
        ? prisma.task.count({
            where: {
              ...active,
              status: { notIn: ['COMPLETED', 'REVIEW'] },
              statusUpdatedAt: { lt: noUpdateCutoff(settings, now) },
            },
          })
        : Promise.resolve(0),
      prisma.task.count({ where: { ...active, ...notDone, helpRequests: { some: { status: 'OPEN' } } } }),
      prisma.task.count({ where: { ...active, ...notDone, revisionCount: { gt: 4 } } }),
    ])
    const byStatus = Object.fromEntries(statusGroups.map((g) => [g.status, g._count._all]))
    const taskSummary = {
      columns: {
        TODO: byStatus.TODO ?? 0,
        IN_PROGRESS: (byStatus.IN_PROGRESS ?? 0) + (byStatus.REVISION ?? 0),
        REVIEW: byStatus.REVIEW ?? 0,
        COMPLETED: byStatus.COMPLETED ?? 0,
      },
      revision: byStatus.REVISION ?? 0,
      atRisk,
      noUpdate,
      helpNeeded,
      revisionExcess,
    }

    const projectSummaries = projects.map((project) => {
      const totalTasks = project.tasks.length

      const completedTasks = project.tasks.filter(
        (task) => task.status === 'COMPLETED',
      ).length

      const progress =
        totalTasks > 0
          ? Math.round((completedTasks / totalTasks) * 100)
          : 0

      const hasOverdueTask = project.tasks.some(
        (task) =>
          task.deadline !== null &&
          task.deadline < now &&
          task.status !== 'COMPLETED',
      )

      const hasOpenHelpRequest = project.tasks.some(
        (task) => task.helpRequests.length > 0,
      )

      const isAtRisk = hasOverdueTask || hasOpenHelpRequest

      const freelancers = new Map<string, { id: string; name: string }>()
      for (const task of project.tasks) for (const a of task.assignments) freelancers.set(a.user.id, a.user)

      return {
        id: project.id,
        name: project.name,
        branch: project.branch?.name ?? null,
        freelancers: [...freelancers.values()],
        client: project.client.name,
        status: project.status,
        progress,
        totalTasks,
        completedTasks,
        endDate: project.endDate,
        isAtRisk,
        hasOverdueTask,
        hasOpenHelpRequest,
      }
    })

    const atRiskProjects = projectSummaries.filter(
      (project) => project.isAtRisk,
    )

    return res.status(200).json({
      success: true,
      data: {
        summary: {
          totalProjects,
          activeProjects,
          completedProjects,
          atRiskProjects: atRiskProjects.length,
        },
        taskSummary,
        projects: projectSummaries,
        atRiskProjects,
      },
    })
  } catch (error) {
    console.error('Dashboard summary error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data dashboard',
    })
  }
}