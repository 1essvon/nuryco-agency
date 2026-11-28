import type { Request, Response } from 'express'
import prisma from '../config/prisma'

export async function getProjects(req: Request, res: Response) {
  try {
    const projects = await prisma.project.findMany({
      include: {
        client: {
          select: {
            id: true,
            name: true,
          },
        },
        branch: {
          select: {
            id: true,
            name: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    return res.status(200).json({
      success: true,
      data: projects,
      total: projects.length,
    })
  } catch (error) {
    console.error('Get projects error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data project',
    })
  }
}
