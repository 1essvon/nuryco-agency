import type { Prisma } from '@prisma/client'
import type { Request } from 'express'
import prisma from '../config/prisma'
import { handler, HttpError, UUID_RE } from '../lib/http'
import { summarize, type ReportTask } from '../domain/report'
import { toCsv } from '../domain/csv'

export function parsePeriod(req: Request) {
  const now = new Date()
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(now.getFullYear(), now.getMonth(), 1)
  const to = req.query.to ? new Date(String(req.query.to)) : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    throw new HttpError(400, 'Periode tidak valid')
  }
  if (to.getTime() - from.getTime() > 400 * 86400000) throw new HttpError(400, 'Periode maksimal 400 hari')
  return { from, to }
}

async function loadReport(req: Request) {
  const { from, to } = parsePeriod(req)
  const branchId = String(req.query.branchId ?? '').trim()
  const projectId = String(req.query.projectId ?? '').trim()
  if ((branchId && !UUID_RE.test(branchId)) || (projectId && !UUID_RE.test(projectId))) {
    throw new HttpError(400, 'Filter tidak valid')
  }
  // Tasks whose deadline falls in the period (tasks without a deadline are
  // included when they were created in the period).
  const where: Prisma.TaskWhereInput = {
    OR: [{ deadline: { gte: from, lte: to } }, { deadline: null, createdAt: { gte: from, lte: to } }],
    ...(branchId && { project: { branchId } }),
    ...(projectId && { projectId }),
  }
  const rows = await prisma.task.findMany({
    where,
    take: 5000,
    orderBy: { deadline: 'asc' },
    select: {
      id: true,
      title: true,
      status: true,
      contentType: true,
      deadline: true,
      scheduledPostAt: true,
      postedAt: true,
      revisionCount: true,
      project: { select: { name: true, branch: { select: { name: true } } } },
      assignments: { orderBy: { assignedAt: 'asc' }, take: 1, select: { user: { select: { name: true } } } },
      statusHistory: {
        where: { toStatus: 'COMPLETED' },
        orderBy: { changedAt: 'desc' },
        take: 1,
        select: { changedAt: true },
      },
      updatedAt: true,
    },
  })
  const tasks: ReportTask[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    contentType: r.contentType,
    deadline: r.deadline,
    scheduledPostAt: r.scheduledPostAt,
    postedAt: r.postedAt,
    revisionCount: r.revisionCount,
    completedAt: r.status === 'COMPLETED' ? r.statusHistory[0]?.changedAt ?? r.updatedAt : null,
    projectName: r.project.name,
    branchName: r.project.branch?.name ?? null,
    assignee: r.assignments[0]?.user.name ?? null,
  }))
  return { period: { from, to }, filters: { branchId: branchId || null, projectId: projectId || null }, ...summarize(tasks) }
}

/** GET /api/reports/progress — UC-18 pratinjau (with drill-down task list). */
export const progressReport = handler('menyusun laporan', async (req, res) => {
  res.json({ success: true, data: await loadReport(req) })
})

/** GET /api/reports/progress.csv — UC-18 unduh. */
export const progressReportCsv = handler('mengekspor laporan', async (req, res) => {
  const report = await loadReport(req)
  const csv = toCsv(report.tasks as unknown as Array<Record<string, unknown>>, [
    ['title', 'Tugas'],
    ['projectName', 'Proyek'],
    ['branchName', 'Cabang'],
    ['assignee', 'Penanggung jawab'],
    ['contentType', 'Jenis konten'],
    ['status', 'Status'],
    ['deadline', 'Tenggat'],
    ['completedAt', 'Selesai'],
    ['onTime', 'Tepat waktu'],
    ['late', 'Terlambat'],
    ['postLate', 'Posting terlambat'],
    ['revisionCount', 'Jumlah revisi'],
  ])
  const name = `laporan-progres-${report.period.from.toISOString().slice(0, 10)}-${report.period.to.toISOString().slice(0, 10)}.csv`
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`)
  res.send(csv)
})
