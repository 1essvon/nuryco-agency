// Kept dependency-free so it can be unit-tested directly with node --test.
const toDateInput = (d: Date) => d.toISOString().slice(0, 10)

export type PeriodKey = 'week' | 'month' | 'quarter' | 'year' | 'custom'

export function periodRange(key: PeriodKey, custom?: { from: string; to: string }, now = new Date()) {
  const end = new Date(now)
  end.setHours(23, 59, 59, 999)
  let start: Date
  if (key === 'week') {
    start = new Date(now)
    start.setDate(now.getDate() - ((now.getDay() + 6) % 7))
  } else if (key === 'month') start = new Date(now.getFullYear(), now.getMonth(), 1)
  else if (key === 'quarter') start = new Date(now.getFullYear(), now.getMonth() - 2, 1)
  else if (key === 'year') start = new Date(now.getFullYear(), 0, 1)
  else return { from: custom?.from ?? toDateInput(now), to: `${custom?.to ?? toDateInput(now)}T23:59:59` }
  start.setHours(0, 0, 0, 0)
  if (key === 'month') end.setTime(new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).getTime())
  return { from: start.toISOString(), to: end.toISOString() }
}
