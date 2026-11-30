import type { Request, Response } from 'express'
import prisma from '../config/prisma'
import { SubmissionStatus } from '@prisma/client'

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

export async function getReviews(req: Request, res: Response) {
  try {
    if (!(await checkManager(req, res))) return

    const requestedPage = Number.parseInt(String(req.query.page || '1'), 10) || 1
    const page = Math.min(100000, Math.max(1, requestedPage))
    const requestedLimit = Number.parseInt(String(req.query.limit || '10'), 10) || 10
    const limit = Math.min(100, Math.max(1, requestedLimit))
    const search = String(req.query.search || '').trim().slice(0, 100)
    const status = String(req.query.status || '').toUpperCase()

    if (status && !['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Filter status tidak valid',
      })
    }

    const where = {
      ...(status ? { status: status as SubmissionStatus } : {}),
      ...(search
        ? {
            OR: [
              {
                submittedBy: {
                  name: { contains: search, mode: 'insensitive' as const },
                },
              },
              {
                task: {
                  title: { contains: search, mode: 'insensitive' as const },
                },
              },
              {
                task: {
                  project: {
                    name: { contains: search, mode: 'insensitive' as const },
                  },
                },
              },
              {
                task: {
                  project: {
                    client: {
                      name: { contains: search, mode: 'insensitive' as const },
                    },
                  },
                },
              },
            ],
          }
        : {}),
    }

    const [submissions, total, statusCounts] = await Promise.all([
      prisma.submission.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          task: {
            include: {
              project: {
                include: {
                  client: {
                    select: { name: true },
                  },
                },
              },
            },
          },
          submittedBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          revisions: {
            include: {
              reviewer: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
            orderBy: {
              createdAt: 'desc',
            },
          },
        },
        orderBy: {
          submittedAt: 'desc',
        },
      }),
      prisma.submission.count({ where }),
      prisma.submission.groupBy({
        by: ['status'],
        _count: { status: true },
      }),
    ])

    const stats = {
      total: statusCounts.reduce((sum, item) => sum + item._count.status, 0),
      pending: statusCounts.find((item) => item.status === 'PENDING')?._count.status || 0,
      approved: statusCounts.find((item) => item.status === 'APPROVED')?._count.status || 0,
      rejected: statusCounts.find((item) => item.status === 'REJECTED')?._count.status || 0,
    }

    return res.status(200).json({
      success: true,
      data: submissions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      stats,
    })
  } catch (error) {
    console.error('Get reviews error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data review',
    })
  }
}

export async function getReviewById(req: Request, res: Response) {
  try {
    if (!(await checkManager(req, res))) return

    const submissionId = String(req.params.id)

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(submissionId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'ID submission tidak valid',
      })
    }

    const submission = await prisma.submission.findUnique({
      where: {
        id: submissionId,
      },
      include: {
        task: {
          include: {
            project: {
              include: {
                client: {
                  select: { name: true },
                },
              },
            },
          },
        },
        submittedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        revisions: {
          include: {
            reviewer: {
              select: {
                id: true,
                name: true,
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    })

    if (!submission) {
      return res.status(404).json({
        success: false,
        message: 'Submission tidak ditemukan',
      })
    }

    return res.status(200).json({
      success: true,
      data: submission,
    })
  } catch (error) {
    console.error('Get review detail error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil detail review',
    })
  }
}

export async function approveSubmission(req: Request, res: Response) {
  try {
    if (!(await checkManager(req, res))) return

    const submissionId = String(req.params.id)

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(submissionId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'ID submission tidak valid',
      })
    }

    const submission = await prisma.submission.findUnique({
      where: { id: submissionId },
    })

    if (!submission) {
      return res.status(404).json({
        success: false,
        message: 'Submission tidak ditemukan',
      })
    }

    if (submission.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: 'Submission ini sudah direview',
      })
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.submission.updateMany({
        where: {
          id: submission.id,
          status: 'PENDING',
        },
        data: { status: 'APPROVED' },
      })

      if (updated.count === 0) {
        return null
      }

      const approvedSubmission = await tx.submission.findUnique({
        where: { id: submission.id },
      })

      await tx.task.update({
        where: { id: submission.taskId },
        data: { status: 'COMPLETED' },
      })

      return approvedSubmission
    })

    if (!result) {
      return res.status(409).json({
        success: false,
        message: 'Submission sudah diproses oleh reviewer lain',
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Submission berhasil disetujui',
      data: result,
    })
  } catch (error) {
    console.error('Approve submission error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal menyetujui submission',
    })
  }
}

export async function rejectSubmission(req: Request, res: Response) {
  try {
    if (!(await checkManager(req, res))) return

    const submissionId = String(req.params.id)

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(submissionId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'ID submission tidak valid',
      })
    }

    const rawNotes = req.body?.notes

    if (typeof rawNotes !== 'string' || !rawNotes.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Catatan revisi wajib diisi',
      })
    }

    const notes = rawNotes.trim()

    if (notes.length > 2000) {
      return res.status(400).json({
        success: false,
        message: 'Catatan revisi maksimal 2000 karakter',
      })
    }

    const submission = await prisma.submission.findUnique({
      where: { id: submissionId },
    })

    if (!submission) {
      return res.status(404).json({
        success: false,
        message: 'Submission tidak ditemukan',
      })
    }

    if (submission.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: 'Submission ini sudah direview',
      })
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.submission.updateMany({
        where: {
          id: submission.id,
          status: 'PENDING',
        },
        data: { status: 'REJECTED' },
      })

      if (updated.count === 0) {
        return null
      }

      const rejectedSubmission = await tx.submission.findUnique({
        where: { id: submission.id },
      })

      await tx.revision.create({
        data: {
          submissionId: submission.id,
          reviewerId: req.authUserId!,
          notes,
        },
      })

      await tx.task.update({
        where: { id: submission.taskId },
        data: { status: 'REVISION' },
      })

      return rejectedSubmission
    })

    if (!result) {
      return res.status(409).json({
        success: false,
        message: 'Submission sudah diproses oleh reviewer lain',
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Revisi berhasil dikirim kepada freelancer',
      data: result,
    })
  } catch (error) {
    console.error('Reject submission error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal meminta revisi submission',
    })
  }
}
