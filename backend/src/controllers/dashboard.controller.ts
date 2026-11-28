import type { Request, Response } from 'express'
import prisma from '../config/prisma'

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
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
    ])

    const now = new Date()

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

      return {
        id: project.id,
        name: project.name,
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