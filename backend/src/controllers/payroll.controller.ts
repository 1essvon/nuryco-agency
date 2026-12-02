import type { ContentType, Prisma } from '@prisma/client'
import { z } from 'zod'
import prisma from '../config/prisma'
import { currentUser, handler, HttpError, parseBody, UUID_RE, uuidParam } from '../lib/http'
import { computePayroll, type CompletedWork } from '../domain/payroll'
import { toCsv } from '../domain/csv'
import { parsePeriod } from './report.controller'

const CONTENT_TYPES: ContentType[] = ['SCRIPT', 'DESIGN', 'VIDEO', 'PHOTO']

async function loadRates() {
  const rows = await prisma.honorRate.findMany()
  return Object.fromEntries(rows.map((r) => [r.contentType, Number(r.amount)])) as Partial<Record<ContentType, number>>
}

/**
 * Completed works in the period: approved submissions (reviewedAt in range),
 * credited to the freelancer who submitted the approved draft.
 */
async function loadWorks(from: Date, to: Date): Promise<CompletedWork[]> {
  const approved = await prisma.submission.findMany({
    where: { status: 'APPROVED', reviewedAt: { gte: from, lte: to }, submittedBy: { role: 'FREELANCER' } },
    select: {
      reviewedAt: true,
      submittedBy: { select: { id: true, name: true } },
      task: { select: { contentType: true, deadline: true, revisionCount: true } },
    },
  })
  return approved.map((a) => ({
    freelancerId: a.submittedBy.id,
    freelancerName: a.submittedBy.name,
    contentType: a.task.contentType,
    onTime: !a.task.deadline || (!!a.reviewedAt && a.reviewedAt <= a.task.deadline),
    revisionCount: a.task.revisionCount,
  }))
}

/** GET /api/payroll/rates */
export const getRates = handler('mengambil tarif', async (_req, res) => {
  const rates = await loadRates()
  res.json({ success: true, data: CONTENT_TYPES.map((t) => ({ contentType: t, amount: rates[t] ?? null })) })
})

const ratesSchema = z.object({
  rates: z
    .array(
      z.object({
        contentType: z.enum(['SCRIPT', 'DESIGN', 'VIDEO', 'PHOTO']),
        amount: z.number().min(0, 'Tarif tidak boleh negatif').max(1_000_000_000),
      }),
    )
    .min(1),
})

/** PUT /api/payroll/rates */
export const updateRates = handler('menyimpan tarif', async (req, res) => {
  const { rates } = parseBody(ratesSchema, req.body)
  await prisma.$transaction(
    rates.map((r) =>
      prisma.honorRate.upsert({
        where: { contentType: r.contentType },
        create: { contentType: r.contentType, amount: r.amount },
        update: { amount: r.amount },
      }),
    ),
  )
  res.json({ success: true, message: 'Tarif disimpan' })
})

/** GET /api/payroll/preview?from=&to= — UC-19 hitung. */
export const previewPayroll = handler('menghitung rekap gaji', async (req, res) => {
  const { from, to } = parsePeriod(req)
  const [works, rates] = await Promise.all([loadWorks(from, to), loadRates()])
  const result = computePayroll(works, rates)
  res.json({
    success: true,
    data: {
      period: { from, to },
      rates,
      ...result,
      warning: result.missingRates.length
        ? `Tarif belum diatur untuk: ${result.missingRates.join(', ')}. Karya tersebut dihitung Rp0.`
        : null,
    },
  })
})

const recapSchema = z.object({
  from: z.string(),
  to: z.string(),
  notes: z.string().trim().max(2000).optional(),
  adjustments: z
    .array(
      z.object({
        freelancerId: z.string().regex(UUID_RE),
        amount: z.number().min(-1_000_000_000).max(1_000_000_000),
        note: z.string().trim().max(500).optional(),
      }),
    )
    .default([]),
})

/** POST /api/payroll/recaps — save the recap (with adjustments). */
export const saveRecap = handler('menyimpan rekap gaji', async (req, res) => {
  const me = currentUser(req)
  const input = parseBody(recapSchema, req.body)
  const { from, to } = parsePeriod({ query: { from: input.from, to: input.to } } as never)
  for (const adj of input.adjustments) {
    if (adj.amount !== 0 && !adj.note) throw new HttpError(400, 'Catatan wajib diisi untuk setiap penyesuaian')
  }
  const [works, rates] = await Promise.all([loadWorks(from, to), loadRates()])
  const result = computePayroll(
    works,
    rates,
    Object.fromEntries(input.adjustments.map((a) => [a.freelancerId, { amount: a.amount, note: a.note }])),
  )
  if (result.lines.length === 0) throw new HttpError(400, 'Tidak ada karya selesai pada periode ini')

  const recap = await prisma.payrollRecap.create({
    data: {
      periodStart: from,
      periodEnd: to,
      notes: input.notes ?? null,
      total: result.total,
      createdById: me.id,
      items: {
        create: result.lines.map((l) => ({
          freelancerId: l.freelancerId,
          completedCount: l.completedCount,
          breakdown: l.breakdown as Prisma.InputJsonValue,
          baseAmount: l.baseAmount,
          adjustment: l.adjustment,
          adjustmentNote: l.adjustmentNote,
          total: l.total,
          onTimeCount: l.onTimeCount,
          avgRevisions: l.avgRevisions,
        })),
      },
    },
    include: { items: true },
  })
  res.status(201).json({ success: true, message: 'Rekap disimpan', data: recap, missingRates: result.missingRates })
})

/** GET /api/payroll/recaps */
export const listRecaps = handler('mengambil rekap gaji', async (_req, res) => {
  const data = await prisma.payrollRecap.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: { createdBy: { select: { id: true, name: true } }, _count: { select: { items: true } } },
  })
  res.json({ success: true, data })
})

/** GET /api/payroll/recaps/:id/export.csv — UC-19 ekspor. */
export const exportRecap = handler('mengekspor rekap gaji', async (req, res) => {
  const id = uuidParam(req, 'id', 'ID rekap')
  const recap = await prisma.payrollRecap.findUnique({
    where: { id },
    include: { items: { include: { freelancer: { select: { name: true, email: true } } } } },
  })
  if (!recap) throw new HttpError(404, 'Rekap tidak ditemukan')
  const csv = toCsv(
    recap.items.map((i) => ({
      name: i.freelancer.name,
      email: i.freelancer.email,
      completed: i.completedCount,
      breakdown: Object.entries(i.breakdown as Record<string, number>).map(([k, v]) => `${k}:${v}`).join(' '),
      onTime: i.onTimeCount,
      avgRevisions: i.avgRevisions,
      base: Number(i.baseAmount),
      adjustment: Number(i.adjustment),
      note: i.adjustmentNote,
      total: Number(i.total),
    })),
    [
      ['name', 'Freelancer'],
      ['email', 'Email'],
      ['completed', 'Karya selesai'],
      ['breakdown', 'Rincian jenis'],
      ['onTime', 'Tepat waktu'],
      ['avgRevisions', 'Rata-rata revisi'],
      ['base', 'Honor dasar'],
      ['adjustment', 'Penyesuaian'],
      ['note', 'Catatan'],
      ['total', 'Total'],
    ],
  )
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="rekap-gaji-${recap.periodStart.toISOString().slice(0, 10)}.csv"`)
  res.send(csv)
})
