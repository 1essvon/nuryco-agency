import type { Request, Response } from 'express'
import { TaskStatus, TaskPriority } from '@prisma/client'
import prisma from '../config/prisma'

export async function getMonitoringTasks(req: Request, res: Response) {
  try {
    const requestedPage = Number.parseInt(String(req.query.page ?? '1'), 10) || 1
    const page = Math.min(100000, Math.max(1, requestedPage))
    const requestedLimit = Number.parseInt(String(req.query.limit ?? '10'), 10) || 10
    const limit = Math.min(100, Math.max(1, requestedLimit))
    const search = String(req.query.search ?? '').trim().slice(0, 100)
    const status = String(req.query.status ?? '').toUpperCase()
    const priority = String(req.query.priority ?? '').toUpperCase()
    const branchId = String(req.query.branchId ?? '').trim()

    if (status && !Object.values(TaskStatus).includes(status as TaskStatus)) {
      return res.status(400).json({ success: false, message: 'Status task tidak valid' })
    }

    if (priority && !Object.values(TaskPriority).includes(priority as TaskPriority)) {
      return res.status(400).json({ success: false, message: 'Priority task tidak valid' })
    }

    if (branchId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(branchId)) {
      return res.status(400).json({ success: false, message: 'ID cabang tidak valid' })
    }

    const baseWhere = {
      project: { status: 'ACTIVE' as const },
    }

    const where = {
      ...baseWhere,
      ...(status ? { status: status as TaskStatus } : {}),
      ...(priority ? { priority: priority as TaskPriority } : {}),
      ...(branchId ? { project: { status: 'ACTIVE' as const, branchId } } : {}),
      ...(search ? {
        OR: [
          { title: { contains: search, mode: 'insensitive' as const } },
          { project: { name: { contains: search, mode: 'insensitive' as const } } },
          { project: { client: { name: { contains: search, mode: 'insensitive' as const } } } },
          {
            assignments: {
              some: {
                status: 'ACTIVE' as const,
                user: { name: { contains: search, mode: 'insensitive' as const } },
              },
            },
          },
        ],
      } : {}),
    }

    const [tasks, total, allActiveTotal, statusGroups, priorityGroups, branches] = await Promise.all([
      prisma.task.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          project: {
            include: {
              client: { select: { name: true } },
              branch: { select: { id: true, name: true } },
            },
          },
          assignments: {
            where: { status: 'ACTIVE' },
            include: { user: { select: { id: true, name: true } } },
          },
          helpRequests: {
            where: { status: 'OPEN' },
            select: { id: true, message: true, requestedById: true },
          },
        },
        orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
      }),
      prisma.task.count({ where }),
      prisma.task.count({ where: baseWhere }),
      prisma.task.groupBy({
        by: ['status'],
        where: baseWhere,
        _count: { _all: true },
      }),
      prisma.task.groupBy({
        by: ['priority'],
        where: baseWhere,
        _count: { _all: true },
      }),
      prisma.branch.findMany({
        where: { projects: { some: { status: 'ACTIVE' } } },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
    ])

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

    const statusStats = Object.fromEntries(
      statusGroups.map((group) => [group.status, group._count._all]),
    )
    const priorityStats = Object.fromEntries(
      priorityGroups.map((group) => [group.priority, group._count._all]),
    )

    return res.status(200).json({
      success: true,
      data,
      branches,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      stats: {
        total: allActiveTotal,
        status: {
          TODO: statusStats.TODO ?? 0,
          IN_PROGRESS: statusStats.IN_PROGRESS ?? 0,
          REVIEW: statusStats.REVIEW ?? 0,
          REVISION: statusStats.REVISION ?? 0,
          COMPLETED: statusStats.COMPLETED ?? 0,
        },
        priority: {
          LOW: priorityStats.LOW ?? 0,
          MEDIUM: priorityStats.MEDIUM ?? 0,
          HIGH: priorityStats.HIGH ?? 0,
          URGENT: priorityStats.URGENT ?? 0,
        },
      },
    })
  } catch (error) {
    console.error('Monitoring tasks error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data pemantauan task',
    })
  }
}
