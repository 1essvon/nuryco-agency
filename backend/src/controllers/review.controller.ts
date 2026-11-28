import type { Request, Response } from 'express'
import prisma from '../config/prisma'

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

    const submissions = await prisma.submission.findMany({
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
    })

    return res.status(200).json({
      success: true,
      data: submissions,
      total: submissions.length,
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

    const submission = await prisma.submission.findUnique({
      where: {
        id: String(req.params.id),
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

    const submission = await prisma.submission.findUnique({
      where: { id: String(req.params.id) },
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

    const result = await prisma.$transaction([
      prisma.submission.update({
        where: { id: submission.id },
        data: { status: 'APPROVED' },
      }),
      prisma.task.update({
        where: { id: submission.taskId },
        data: { status: 'COMPLETED' },
      }),
    ])

    return res.status(200).json({
      success: true,
      message: 'Submission berhasil disetujui',
      data: result[0],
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

    const notes = req.body.notes?.trim()

    if (!notes) {
      return res.status(400).json({
        success: false,
        message: 'Catatan revisi wajib diisi',
      })
    }

    const submission = await prisma.submission.findUnique({
      where: { id: String(req.params.id) },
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

    const result = await prisma.$transaction([
      prisma.submission.update({
        where: { id: submission.id },
        data: { status: 'REJECTED' },
      }),
      prisma.revision.create({
        data: {
          submissionId: submission.id,
          reviewerId: req.authUserId!,
          notes,
        },
      }),
      prisma.task.update({
        where: { id: submission.taskId },
        data: { status: 'REVISION' },
      }),
    ])

    return res.status(200).json({
      success: true,
      message: 'Revisi berhasil dikirim kepada freelancer',
      data: result[0],
    })
  } catch (error) {
    console.error('Reject submission error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal meminta revisi submission',
    })
  }
}
