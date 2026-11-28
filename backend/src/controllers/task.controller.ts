import type { Request, Response } from 'express'
import prisma from '../config/prisma'

const taskStatuses = ['TODO', 'IN_PROGRESS', 'REVIEW', 'REVISION', 'COMPLETED']
const taskPriorities = ['LOW', 'MEDIUM', 'HIGH', 'URGENT']

async function checkManager(req: Request, res: Response) {
  const user = await prisma.user.findUnique({
    where: { id: req.authUserId },
    select: { role: true },
  })

  if (!user || !['FOUNDER', 'MANAGEMENT'].includes(user.role)) {
    res.status(403).json({
      success: false,
      message: 'Anda tidak memiliki akses',
    })
    return false
  }

  return true
}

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
    if (!(await checkManager(req, res))) return

    const tasks = await prisma.task.findMany({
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
          },
        },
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
    })

    return res.status(200).json({
      success: true,
      data: tasks,
      total: tasks.length,
    })
  } catch (error) {
    console.error('Get tasks error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data task',
    })
  }
}

export async function getTaskById(req: Request, res: Response) {
  try {
    if (!(await checkManager(req, res))) return

    const id = String(req.params.id)

    const task = await prisma.task.findUnique({
      where: { id },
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
          },
        },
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
        submissions: {
          orderBy: { submittedAt: 'desc' },
        },
        assets: true,
      },
    })

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task tidak ditemukan',
      })
    }

    return res.status(200).json({
      success: true,
      data: task,
    })
  } catch (error) {
    console.error('Get task detail error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil detail task',
    })
  }
}

export async function createTask(req: Request, res: Response) {
  try {
    if (!(await checkManager(req, res))) return

    const {
      title,
      description,
      projectId,
      freelancerIds = [],
      priority = 'MEDIUM',
      deadline,
    } = req.body

    if (
      typeof title !== 'string' ||
      !title.trim() ||
      typeof projectId !== 'string' ||
      !Array.isArray(freelancerIds) ||
      !freelancerIds.every((id: unknown) => typeof id === 'string')
    ) {
      return res.status(400).json({
        success: false,
        message: 'Judul, project, dan daftar freelancer tidak valid',
      })
    }

    if (!taskPriorities.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: 'Prioritas task tidak valid',
      })
    }

    const uniqueFreelancerIds = [...new Set(freelancerIds)]

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    })

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project tidak ditemukan',
      })
    }

    if (!(await validateFreelancers(uniqueFreelancerIds))) {
      return res.status(400).json({
        success: false,
        message: 'Freelancer tidak valid atau sudah nonaktif',
      })
    }

    const parsedDeadline = deadline ? new Date(deadline) : null

    if (deadline && (!parsedDeadline || isNaN(parsedDeadline.getTime()))) {
      return res.status(400).json({
        success: false,
        message: 'Deadline tidak valid',
      })
    }

    const task = await prisma.task.create({
      data: {
        title: title.trim(),
        description: typeof description === 'string' ? description.trim() : null,
        projectId,
        createdById: req.authUserId!,
        priority,
        deadline: parsedDeadline,
        assignments: {
          create: uniqueFreelancerIds.map((userId: string) => ({
            userId,
            status: 'ACTIVE',
          })),
        },
      },
      include: {
        project: {
          select: {
            id: true,
            name: true,
          },
        },
        assignments: {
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
      },
    })

    return res.status(201).json({
      success: true,
      message: 'Task berhasil dibuat',
      data: task,
    })
  } catch (error) {
    console.error('Create task error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal membuat task',
    })
  }
}

export async function updateTask(req: Request, res: Response) {
  try {
    if (!(await checkManager(req, res))) return

    const id = String(req.params.id)
    const {
      title,
      description,
      projectId,
      freelancerIds,
      status,
      priority,
      deadline,
    } = req.body

    const existingTask = await prisma.task.findUnique({
      where: { id },
      select: { id: true },
    })

    if (!existingTask) {
      return res.status(404).json({
        success: false,
        message: 'Task tidak ditemukan',
      })
    }

    if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Judul task tidak boleh kosong',
      })
    }

    if (status !== undefined && !taskStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status task tidak valid',
      })
    }

    if (priority !== undefined && !taskPriorities.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: 'Prioritas task tidak valid',
      })
    }

    if (projectId !== undefined) {
      const project = await prisma.project.findUnique({
        where: { id: projectId },
        select: { id: true },
      })

      if (!project) {
        return res.status(404).json({
          success: false,
          message: 'Project tidak ditemukan',
        })
      }
    }

    let uniqueFreelancerIds: string[] | undefined

    if (freelancerIds !== undefined) {
      if (
        !Array.isArray(freelancerIds) ||
        !freelancerIds.every((userId: unknown) => typeof userId === 'string')
      ) {
        return res.status(400).json({
          success: false,
          message: 'Daftar freelancer tidak valid',
        })
      }

      uniqueFreelancerIds = [...new Set(freelancerIds)]

      if (!(await validateFreelancers(uniqueFreelancerIds))) {
        return res.status(400).json({
          success: false,
          message: 'Freelancer tidak valid atau sudah nonaktif',
        })
      }
    }

    let parsedDeadline: Date | null | undefined

    if (deadline !== undefined) {
      parsedDeadline = deadline ? new Date(deadline) : null

      if (deadline && (!parsedDeadline || isNaN(parsedDeadline.getTime()))) {
        return res.status(400).json({
          success: false,
          message: 'Deadline tidak valid',
        })
      }
    }

    const task = await prisma.$transaction(async (tx) => {
      if (uniqueFreelancerIds !== undefined) {
        const currentAssignments = await tx.taskAssignment.findMany({
          where: {
            taskId: id,
            status: 'ACTIVE',
          },
          select: { userId: true },
        })

        const currentIds = currentAssignments.map((assignment) => assignment.userId)

        const removedIds = currentIds.filter(
          (userId) => !uniqueFreelancerIds!.includes(userId),
        )

        const addedIds = uniqueFreelancerIds.filter(
          (userId) => !currentIds.includes(userId),
        )

        if (removedIds.length > 0) {
          await tx.taskAssignment.updateMany({
            where: {
              taskId: id,
              userId: { in: removedIds },
              status: 'ACTIVE',
            },
            data: {
              status: 'REMOVED',
              removedAt: new Date(),
            },
          })
        }

        if (addedIds.length > 0) {
          await tx.taskAssignment.createMany({
            data: addedIds.map((userId) => ({
              taskId: id,
              userId,
              status: 'ACTIVE' as const,
            })),
          })
        }
      }

      return tx.task.update({
        where: { id },
        data: {
          ...(title !== undefined && { title: title.trim() }),
          ...(description !== undefined && {
            description: typeof description === 'string' ? description.trim() : null,
          }),
          ...(projectId !== undefined && { projectId }),
          ...(status !== undefined && { status }),
          ...(priority !== undefined && { priority }),
          ...(deadline !== undefined && { deadline: parsedDeadline }),
        },
        include: {
          project: {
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
        },
      })
    })

    return res.status(200).json({
      success: true,
      message: 'Task berhasil diperbarui',
      data: task,
    })
  } catch (error) {
    console.error('Update task error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui task',
    })
  }
}

export async function deleteTask(req: Request, res: Response) {
  try {
    if (!(await checkManager(req, res))) return

    const id = String(req.params.id)

    const task = await prisma.task.findUnique({
      where: { id },
      select: { id: true },
    })

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task tidak ditemukan',
      })
    }

    await prisma.task.delete({
      where: { id },
    })

    return res.status(200).json({
      success: true,
      message: 'Task berhasil dihapus',
    })
  } catch (error) {
    console.error('Delete task error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal menghapus task',
    })
  }
}
