/**
 * UC-19 Rekap Gaji dan Kinerja (design MH-16 / FH-15):
 * honor dasar = karya selesai × tarif per karya freelancer;
 * total = honor dasar + penyesuaian (bonus / potongan, catatan wajib).
 */

export interface CompletedWork {
  freelancerId: string
  onTime: boolean
  revisionCount: number
}

export interface FreelancerInfo {
  id: string
  name: string
  specialization: string | null
  rate: number | null
}

export interface PayrollLine {
  freelancerId: string
  freelancerName: string
  specialization: string | null
  completedCount: number
  onTimeCount: number
  onTimeRate: number
  avgRevisions: number
  rate: number | null
  baseAmount: number | null
  adjustment: number
  adjustmentNote: string | null
  total: number | null
}

export interface Adjustment {
  amount: number
  note?: string | null
}

/** Month string "YYYY-MM" → [start, end] in server local time. */
export function monthRange(period: string): { start: Date; end: Date } | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2]) - 1
  return { start: new Date(y, mo, 1), end: new Date(y, mo + 1, 0, 23, 59, 59, 999) }
}

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)

export function computePayroll(
  works: CompletedWork[],
  freelancers: FreelancerInfo[],
  adjustments: Record<string, Adjustment> = {},
) {
  const byId = new Map(freelancers.map((f) => [f.id, f]))
  const acc = new Map<string, { count: number; onTime: number; revisions: number }>()
  for (const w of works) {
    const a = acc.get(w.freelancerId) ?? { count: 0, onTime: 0, revisions: 0 }
    a.count++
    a.revisions += w.revisionCount
    if (w.onTime) a.onTime++
    acc.set(w.freelancerId, a)
  }

  const lines: PayrollLine[] = []
  for (const [freelancerId, a] of acc) {
    const f = byId.get(freelancerId)
    if (!f) continue
    const adj = adjustments[freelancerId]
    const adjustment = adj?.amount ?? 0
    const baseAmount = f.rate === null ? null : a.count * f.rate
    lines.push({
      freelancerId,
      freelancerName: f.name,
      specialization: f.specialization,
      completedCount: a.count,
      onTimeCount: a.onTime,
      onTimeRate: pct(a.onTime, a.count),
      avgRevisions: a.count ? Math.round((a.revisions / a.count) * 10) / 10 : 0,
      rate: f.rate,
      baseAmount,
      adjustment,
      adjustmentNote: adj?.note ?? null,
      total: baseAmount === null ? null : baseAmount + adjustment,
    })
  }
  lines.sort((x, y) => x.freelancerName.localeCompare(y.freelancerName))

  const missingRates = lines.filter((l) => l.rate === null).map((l) => l.freelancerName)
  const completed = lines.reduce((s, l) => s + l.completedCount, 0)
  const onTime = lines.reduce((s, l) => s + l.onTimeCount, 0)
  const complete = missingRates.length === 0
  return {
    lines,
    missingRates,
    totals: {
      completed,
      freelancers: lines.length,
      onTimeRate: completed ? pct(onTime, completed) : null,
      baseAmount: complete ? lines.reduce((s, l) => s + (l.baseAmount ?? 0), 0) : null,
      adjustment: lines.reduce((s, l) => s + l.adjustment, 0),
      total: complete ? lines.reduce((s, l) => s + (l.total ?? 0), 0) : null,
    },
  }
}
