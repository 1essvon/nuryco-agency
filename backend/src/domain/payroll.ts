import type { ContentType } from '@prisma/client'

export interface CompletedWork {
  freelancerId: string
  freelancerName: string
  contentType: ContentType | null
  onTime: boolean
  revisionCount: number
}

export interface PayrollLine {
  freelancerId: string
  freelancerName: string
  completedCount: number
  breakdown: Record<string, number>
  baseAmount: number
  adjustment: number
  adjustmentNote: string | null
  total: number
  onTimeCount: number
  avgRevisions: number
}

/**
 * UC-19: honor = number of completed works per content type x rate for that
 * content type, plus an optional manual adjustment. Content types without a
 * rate (or tasks without a content type) are reported in `missingRates`.
 */
export function computePayroll(
  works: CompletedWork[],
  rates: Partial<Record<ContentType, number>>,
  adjustments: Record<string, { amount: number; note?: string | null }> = {},
) {
  const byFreelancer = new Map<string, PayrollLine & { revisions: number }>()
  const missingRates = new Set<string>()

  for (const w of works) {
    let line = byFreelancer.get(w.freelancerId)
    if (!line) {
      line = {
        freelancerId: w.freelancerId,
        freelancerName: w.freelancerName,
        completedCount: 0,
        breakdown: {},
        baseAmount: 0,
        adjustment: 0,
        adjustmentNote: null,
        total: 0,
        onTimeCount: 0,
        avgRevisions: 0,
        revisions: 0,
      }
      byFreelancer.set(w.freelancerId, line)
    }
    const key = w.contentType ?? 'TANPA_JENIS'
    line.completedCount++
    line.breakdown[key] = (line.breakdown[key] ?? 0) + 1
    line.revisions += w.revisionCount
    if (w.onTime) line.onTimeCount++
    const rate = w.contentType ? rates[w.contentType] : undefined
    if (rate === undefined) missingRates.add(key)
    else line.baseAmount += rate
  }

  for (const [freelancerId, adj] of Object.entries(adjustments)) {
    const line = byFreelancer.get(freelancerId)
    if (line) {
      line.adjustment = adj.amount
      line.adjustmentNote = adj.note ?? null
    }
  }

  const lines: PayrollLine[] = [...byFreelancer.values()].map(({ revisions, ...l }) => ({
    ...l,
    avgRevisions: l.completedCount ? Math.round((revisions / l.completedCount) * 10) / 10 : 0,
    total: l.baseAmount + l.adjustment,
  }))
  lines.sort((a, b) => a.freelancerName.localeCompare(b.freelancerName))
  return {
    lines,
    total: lines.reduce((s, l) => s + l.total, 0),
    missingRates: [...missingRates],
  }
}
