import type { Request, Response } from 'express'
import prisma from '../config/prisma'

async function checkFreelancer(req: Request, res: Response) {
  const user = await prisma.user.findUnique({
    where: { id: req.authUserId },
    select: { role: true, isActive: true },
  })

  if (!user || user.role !== 'FREELANCER' || !user.isActive) {
    res.status(403).json({
      success: false,
      message: 'Akses khusus freelancer aktif',
    })
    return false
  }

  return true
}

export async function getFreelancerTasks(req: Request, res: Response) {
  try {
    if (!(await checkFreelancer(req, res))) return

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
    if (!(await checkFreelancer(req, res))) return

    const userId = req.authUserId!
    const id = String(req.params.id)

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'ID task tidak valid',
      })
    }

    const task = await prisma.task.findFirst({
      where: {
        id,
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
    if (!(await checkFreelancer(req, res))) return

    const userId = req.authUserId!
    const taskId = String(req.params.id)
    const { fileUrl, notes } = req.body

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(taskId)) {
      return res.status(400).json({
        success: false,
        message: 'ID task tidak valid',
      })
    }

    if (typeof fileUrl !== 'string' || !fileUrl.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Link hasil pekerjaan wajib diisi',
      })
    }

    const trimmedFileUrl = fileUrl.trim()

    if (trimmedFileUrl.length > 2048) {
      return res.status(400).json({
        success: false,
        message: 'Link submission maksimal 2048 karakter',
      })
    }

    let parsedFileUrl: URL

    try {
      parsedFileUrl = new URL(trimmedFileUrl)
    } catch {
      return res.status(400).json({
        success: false,
        message: 'Link submission tidak valid',
      })
    }

    if (
      parsedFileUrl.protocol !== 'https:' ||
      !parsedFileUrl.hostname ||
      parsedFileUrl.username ||
      parsedFileUrl.password
    ) {
      return res.status(400).json({
        success: false,
        message: 'Link submission harus menggunakan URL HTTPS yang valid',
      })
    }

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

      await tx.task.update({
        where: { id: taskId },
        data: { status: 'REVIEW' },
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
    if (!(await checkFreelancer(req, res))) return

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
