import type { Request, Response } from 'express'
import prisma from '../config/prisma'
import { Prisma, TaskStatus, TaskPriority } from '@prisma/client'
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

export async function getTaskById(req: Request, res: Response) {
  try {

    const id = String(req.params.id)

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'ID task tidak valid',
      })
    }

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

    const {
      title,
      description,
      projectId,
      freelancerIds = [],
      priority = 'MEDIUM',
      deadline,
    } = req.body

    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    if (
      typeof title !== 'string' ||
      !title.trim() ||
      title.trim().length > 200 ||
      typeof projectId !== 'string' ||
      !uuidRegex.test(projectId) ||
      !Array.isArray(freelancerIds) ||
      freelancerIds.length > 50 ||
      !freelancerIds.every(
        (id: unknown) => typeof id === 'string' && uuidRegex.test(id),
      ) ||
      (description !== undefined &&
        description !== null &&
        (typeof description !== 'string' || description.length > 5000))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Data task tidak valid atau melebihi batas',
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

    if (
      deadline !== undefined &&
      deadline !== null &&
      deadline !== '' &&
      (typeof deadline !== 'string' || deadline.length > 100)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Deadline harus berupa string tanggal',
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

    const id = String(req.params.id)
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    if (!uuidRegex.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'ID task tidak valid',
      })
    }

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
      select: { id: true, status: true },
    })

    if (!existingTask) {
      return res.status(404).json({
        success: false,
        message: 'Task tidak ditemukan',
      })
    }

    if (
      title !== undefined &&
      (typeof title !== 'string' || !title.trim() || title.trim().length > 200)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Judul task wajib diisi dan maksimal 200 karakter',
      })
    }

    if (
      description !== undefined &&
      description !== null &&
      (typeof description !== 'string' || description.length > 5000)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Deskripsi task maksimal 5000 karakter',
      })
    }

    if (status !== undefined && !taskStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status task tidak valid',
      })
    }

    const statusChanged = status !== undefined && status !== existingTask.status

    if (statusChanged) {
      const transition = checkManualTransition(existingTask.status, status as TaskStatus)
      if (!transition.ok) {
        return res.status(409).json({
          success: false,
          message: transition.message,
        })
      }
    }

    if (priority !== undefined && !taskPriorities.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: 'Prioritas task tidak valid',
      })
    }

    if (projectId !== undefined) {
      if (typeof projectId !== 'string' || !uuidRegex.test(projectId)) {
        return res.status(400).json({
          success: false,
          message: 'ID project tidak valid',
        })
      }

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
        freelancerIds.length > 50 ||
        !freelancerIds.every(
          (userId: unknown) => typeof userId === 'string' && uuidRegex.test(userId),
        )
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
      if (
        deadline !== null &&
        deadline !== '' &&
        (typeof deadline !== 'string' || deadline.length > 100)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Deadline harus berupa string tanggal',
        })
      }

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

      if (statusChanged) {
        await changeTaskStatus(tx, {
          taskId: id,
          from: existingTask.status,
          to: status as TaskStatus,
          byId: req.authUserId!,
        })
      }

      return tx.task.update({
        where: { id },
        data: {
          ...(title !== undefined && { title: title.trim() }),
          ...(description !== undefined && {
            description: typeof description === 'string' ? description.trim() : null,
          }),
          ...(projectId !== undefined && { projectId }),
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
