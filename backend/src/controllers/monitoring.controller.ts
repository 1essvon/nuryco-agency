import type { Request, Response } from 'express'
import prisma from '../config/prisma'

export async function getMonitoringTasks(
  _req: Request,
  res: Response,
) {
  try {
    const tasks = await prisma.task.findMany({
      where: {
        project: {
          status: 'ACTIVE',
        },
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
        assignments: {
          where: {
            status: 'ACTIVE',
          },
          include: {
            user: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        helpRequests: {
          where: {
            status: 'OPEN',
          },
          select: {
            id: true,
            message: true,
            requestedById: true,
          },
        },
      },
      orderBy: [
        {
          deadline: 'asc',
        },
        {
          createdAt: 'desc',
        },
      ],
    })

    const data = tasks.map((task) => ({
      id: task.id,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      deadline: task.deadline,

      project: {
        id: task.project.id,
        name: task.project.name,
        client: task.project.client.name,
        branch: task.project.branch,
      },

      freelancers: task.assignments.map((assignment) => ({
        id: assignment.user.id,
        name: assignment.user.name,
      })),

      helpRequests: task.helpRequests,
      hasOpenHelpRequest: task.helpRequests.length > 0,
    }))

    return res.status(200).json({
      success: true,
      data,
      total: data.length,
    })
  } catch (error) {
    console.error('Monitoring tasks error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data pemantauan task',
    })
  }
}
