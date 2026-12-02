import type { Request } from 'express'
import { z } from 'zod'
import prisma from '../config/prisma'
import { currentUser, handler, HttpError, parseBody, UUID_RE, uuidParam } from '../lib/http'
import { computePayroll, monthRange, type Adjustment, type CompletedWork, type PayrollLine } from '../domain/payroll'
import { toCsv } from '../domain/csv'

function periodFrom(value: unknown) {
  const now = new Date()
  const period = typeof value === 'string' && value ? value : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const range = monthRange(period)
  if (!range) throw new HttpError(400, 'Periode harus berformat YYYY-MM')
  return { period, ...range }
}

/**
 * Completed works in the month: approved submissions (reviewedAt in range),
 * credited to the freelancer who submitted the approved draft.
 */
async function loadApprovedWorks(start: Date, end: Date, freelancerId?: string) {
  return prisma.submission.findMany({
    where: {
      status: 'APPROVED',
      reviewedAt: { gte: start, lte: end },
      submittedBy: { role: 'FREELANCER' },
      ...(freelancerId && { submittedById: freelancerId }),
    },
    orderBy: { reviewedAt: 'asc' },
    select: {
      reviewedAt: true,
      submittedById: true,
      task: {
        select: {
          id: true,
          title: true,
          deadline: true,
          revisionCount: true,
          contentType: true,
          project: { select: { name: true, branch: { select: { name: true } } } },
        },
      },
    },
  })
}

const isOnTime = (reviewedAt: Date | null, deadline: Date | null) =>
  !deadline || (!!reviewedAt && reviewedAt <= deadline)

async function liveRecap(start: Date, end: Date, adjustments: Record<string, Adjustment> = {}) {
  const approved = await loadApprovedWorks(start, end)
  const works: CompletedWork[] = approved.map((a) => ({
    freelancerId: a.submittedById,
    onTime: isOnTime(a.reviewedAt, a.task.deadline),
    revisionCount: a.task.revisionCount,
  }))
  const ids = [...new Set(works.map((w) => w.freelancerId))]
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, specialization: true, ratePerWork: true },
  })
  return computePayroll(
    works,
    users.map((u) => ({ id: u.id, name: u.name, specialization: u.specialization, rate: u.ratePerWork === null ? null : Number(u.ratePerWork) })),
    adjustments,
  )
}

async function savedRecap(period: string) {
  return prisma.payrollRecap.findUnique({
    where: { period },
    include: {
      createdBy: { select: { id: true, name: true, role: true } },
      items: { include: { freelancer: { select: { id: true, name: true, specialization: true } } } },
    },
  })
}

function linesFromSaved(recap: NonNullable<Awaited<ReturnType<typeof savedRecap>>>): PayrollLine[] {
  return recap.items
    .map((i) => ({
      freelancerId: i.freelancerId,
      freelancerName: i.freelancer.name,
      specialization: i.freelancer.specialization,
      completedCount: i.completedCount,
      onTimeCount: i.onTimeCount,
      onTimeRate: i.completedCount ? Math.round((i.onTimeCount / i.completedCount) * 100) : 0,
      avgRevisions: i.avgRevisions,
      rate: Number(i.rate),
      baseAmount: Number(i.baseAmount),
      adjustment: Number(i.adjustment),
      adjustmentNote: i.adjustmentNote,
      total: Number(i.total),
    }))
    .sort((a, b) => a.freelancerName.localeCompare(b.freelancerName))
}

function totalsOf(lines: PayrollLine[]) {
  const completed = lines.reduce((s, l) => s + l.completedCount, 0)
  const onTime = lines.reduce((s, l) => s + l.onTimeCount, 0)
  return {
    completed,
    freelancers: lines.length,
    onTimeRate: completed ? Math.round((onTime / completed) * 100) : null,
    baseAmount: lines.reduce((s, l) => s + (l.baseAmount ?? 0), 0),
    adjustment: lines.reduce((s, l) => s + l.adjustment, 0),
    total: lines.reduce((s, l) => s + (l.total ?? 0), 0),
  }
}

/**
 * GET /api/payroll?period=YYYY-MM — MH-16 / FH-15.
 * A saved recap is returned as stored (final); otherwise it is computed live.
 */
export const getPayroll = handler('mengambil rekap gaji', async (req, res) => {
  const { period, start, end } = periodFrom(req.query.period)
  const saved = await savedRecap(period)
  if (saved) {
    const lines = linesFromSaved(saved)
    return res.json({
      success: true,
      data: {
        period,
        saved: { id: saved.id, createdAt: saved.createdAt, createdBy: saved.createdBy },
        lines,
        totals: totalsOf(lines),
        missingRates: [],
      },
    })
  }
  const live = await liveRecap(start, end)
  res.json({ success: true, data: { period, saved: null, ...live } })
})

const saveSchema = z.object({
  period: z.string(),
  adjustments: z
    .array(
      z.object({
        freelancerId: z.string().regex(UUID_RE, 'Freelancer tidak valid'),
        amount: z.number().min(-1_000_000_000).max(1_000_000_000),
        note: z.string().trim().max(500).optional(),
      }),
    )
    .default([]),
})

/** POST /api/payroll — Manajer saves the month's recap (final, one per month). */
export const savePayroll = handler('menyimpan rekap gaji', async (req, res) => {
  const me = currentUser(req)
  const input = parseBody(saveSchema, req.body)
  const { period, start, end } = periodFrom(input.period)
  for (const adj of input.adjustments) {
    if (adj.amount !== 0 && !adj.note) throw new HttpError(400, 'Catatan wajib diisi untuk setiap penyesuaian')
  }
  if (await prisma.payrollRecap.findUnique({ where: { period }, select: { id: true } })) {
    throw new HttpError(409, 'Rekap periode ini sudah tersimpan')
  }
  const live = await liveRecap(
    start,
    end,
    Object.fromEntries(input.adjustments.map((a) => [a.freelancerId, { amount: a.amount, note: a.note }])),
  )
  if (live.lines.length === 0) throw new HttpError(400, 'Belum ada karya selesai pada periode ini')
  if (live.missingRates.length > 0) {
    throw new HttpError(400, `Tarif per karya belum diatur untuk: ${live.missingRates.join(', ')}`, { code: 'MISSING_RATES' })
  }
  const unknown = input.adjustments.filter((a) => !live.lines.some((l) => l.freelancerId === a.freelancerId))
  if (unknown.length) throw new HttpError(400, 'Penyesuaian hanya untuk freelancer yang ada di rekap')

  const recap = await prisma.payrollRecap.create({
    data: {
      period,
      periodStart: start,
      periodEnd: end,
      total: live.totals.total ?? 0,
      createdById: me.id,
      items: {
        create: live.lines.map((l) => ({
          freelancerId: l.freelancerId,
          completedCount: l.completedCount,
          onTimeCount: l.onTimeCount,
          avgRevisions: l.avgRevisions,
          rate: l.rate ?? 0,
          baseAmount: l.baseAmount ?? 0,
          adjustment: l.adjustment,
          adjustmentNote: l.adjustmentNote,
          total: l.total ?? 0,
        })),
      },
    },
  })
  res.status(201).json({ success: true, message: `Rekap ${period} tersimpan`, data: { id: recap.id, createdAt: recap.createdAt } })
})

/** GET /api/payroll/freelancers/:id?period= — MH-16c / FH-15a detail. */
export const getFreelancerPayroll = handler('mengambil detail rekap', async (req: Request, res) => {
  const freelancerId = uuidParam(req, 'id', 'ID freelancer')
  const { period, start, end } = periodFrom(req.query.period)
  const user = await prisma.user.findFirst({
    where: { id: freelancerId, role: 'FREELANCER' },
    select: { id: true, name: true, specialization: true, ratePerWork: true },
  })
  if (!user) throw new HttpError(404, 'Freelancer tidak ditemukan')
  const [approved, saved] = await Promise.all([loadApprovedWorks(start, end, freelancerId), savedRecap(period)])
  const savedItem = saved?.items.find((i) => i.freelancerId === freelancerId)
  const rate = savedItem ? Number(savedItem.rate) : user.ratePerWork === null ? null : Number(user.ratePerWork)
  const works = approved.map((a) => ({
    taskId: a.task.id,
    title: a.task.title,
    branch: a.task.project.branch?.name ?? a.task.project.name,
    completedAt: a.reviewedAt,
    revisionCount: a.task.revisionCount,
    onTime: isOnTime(a.reviewedAt, a.task.deadline),
    honor: rate,
  }))
  const count = savedItem?.completedCount ?? works.length
  const onTime = savedItem?.onTimeCount ?? works.filter((w) => w.onTime).length
  const base = savedItem ? Number(savedItem.baseAmount) : rate === null ? null : rate * works.length
  const adjustment = savedItem ? Number(savedItem.adjustment) : 0
  res.json({
    success: true,
    data: {
      period,
      saved: !!saved,
      freelancer: { id: user.id, name: user.name, specialization: user.specialization, rate },
      summary: {
        completed: count,
        onTimeRate: count ? Math.round((onTime / count) * 100) : null,
        avgRevisions: savedItem?.avgRevisions ?? (works.length ? Math.round((works.reduce((s, w) => s + w.revisionCount, 0) / works.length) * 10) / 10 : 0),
        baseAmount: base,
        adjustment,
        adjustmentNote: savedItem?.adjustmentNote ?? null,
        total: base === null ? null : base + adjustment,
      },
      works,
    },
  })
})

/** GET /api/payroll/export.csv?period= — Unduh Rekap (saved recaps only). */
export const exportPayroll = handler('mengunduh rekap gaji', async (req, res) => {
  const { period } = periodFrom(req.query.period)
  const saved = await savedRecap(period)
  if (!saved) throw new HttpError(404, 'Simpan rekap terlebih dahulu sebelum mengunduh')
  const lines = linesFromSaved(saved)
  const csv = toCsv(
    lines.map((l) => ({ ...l })) as unknown as Array<Record<string, unknown>>,
    [
      ['freelancerName', 'Freelancer'],
      ['specialization', 'Spesialisasi'],
      ['completedCount', 'Karya selesai'],
      ['onTimeRate', 'Tepat waktu (%)'],
      ['avgRevisions', 'Rata-rata revisi'],
      ['rate', 'Tarif per karya'],
      ['baseAmount', 'Honor dasar'],
      ['adjustment', 'Penyesuaian'],
      ['adjustmentNote', 'Catatan penyesuaian'],
      ['total', 'Total honor'],
    ],
  )
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="rekap-gaji-${period}.csv"`)
  res.send(csv)
})
