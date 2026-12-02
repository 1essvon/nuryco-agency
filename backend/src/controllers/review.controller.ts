import type { Request, Response } from 'express'
import prisma from '../config/prisma'
import { handler } from '../lib/http'
import { SubmissionStatus } from '@prisma/client'
import { completeApprovedTask, requestRevision } from '../domain/review'

export async function getReviews(req: Request, res: Response) {
  try {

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

      // Multi-assignee tasks: once one draft is approved the task is done, so
      // any other drafts still waiting for review are closed as SUPERSEDED
      // (not REJECTED: they did not receive revision notes).
      await tx.submission.updateMany({
        where: {
          taskId: submission.taskId,
          status: 'PENDING',
          id: { not: submission.id },
        },
        data: { status: 'SUPERSEDED' },
      })

      await completeApprovedTask(tx, {
        taskId: submission.taskId,
        submissionId: submission.id,
        submittedById: approvedSubmission?.submittedById ?? submission.submittedById,
        reviewerId: req.authUserId!,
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

      await requestRevision(tx, {
        taskId: submission.taskId,
        submissionId: submission.id,
        submittedById: rejectedSubmission?.submittedById ?? submission.submittedById,
        reviewerId: req.authUserId!,
        notes,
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

/**
 * GET /api/reviews/queue — FH-11 Antrean Review: pending drafts with version
 * number, recent decisions, and the three counters.
 */
export const getReviewQueue = handler('mengambil antrean review', async (_req, res) => {
  const now = new Date()
  const weekStart = new Date(now)
  weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7))
  weekStart.setHours(0, 0, 0, 0)

  const taskSelect = {
    id: true,
    title: true,
    status: true,
    revisionCount: true,
    project: { select: { name: true, branch: { select: { name: true } } } },
  } as const
  const [pending, recent, inRevision, approvedThisWeek] = await Promise.all([
    prisma.submission.findMany({
      where: { status: 'PENDING' },
      orderBy: { submittedAt: 'asc' },
      take: 100,
      select: {
        id: true,
        submittedAt: true,
        taskId: true,
        submittedBy: { select: { id: true, name: true } },
        task: { select: { ...taskSelect, _count: { select: { submissions: true } } } },
      },
    }),
    prisma.submission.findMany({
      where: { status: { in: ['APPROVED', 'REJECTED'] }, reviewedAt: { not: null } },
      orderBy: { reviewedAt: 'desc' },
      take: 10,
      select: {
        id: true,
        status: true,
        reviewedAt: true,
        taskId: true,
        submittedBy: { select: { id: true, name: true } },
        reviewedBy: { select: { id: true, name: true } },
        task: { select: taskSelect },
      },
    }),
    prisma.task.count({ where: { status: 'REVISION' } }),
    prisma.submission.count({ where: { status: 'APPROVED', reviewedAt: { gte: weekStart } } }),
  ])

  // Version = position of the draft among the task's drafts (v1, v2, ...).
  const versions = await Promise.all(
    pending.map((p) => prisma.submission.count({ where: { taskId: p.taskId, submittedAt: { lte: p.submittedAt } } })),
  )

  res.json({
    success: true,
    data: {
      stats: { pending: pending.length, inRevision, approvedThisWeek },
      pending: pending.map((p, i) => ({ ...p, version: versions[i] })),
      recent,
    },
  })
})
