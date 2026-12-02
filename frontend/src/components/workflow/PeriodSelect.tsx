import { useState } from 'react'
import { inputClass } from '@/components/ui/kit'
import { toDateInput } from '@/lib/format'
import { periodRange, type PeriodKey } from '@/lib/period'

/** Dropdown "Filter Periode" (Figma overlay 333:10921). */
export function PeriodSelect({ onChange }: { onChange: (range: { from: string; to: string }) => void }) {
  const [key, setKey] = useState<PeriodKey>('month')
  const [custom, setCustom] = useState(() => {
    const today = toDateInput(new Date())
    return { from: today, to: today }
  })
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label="Periode"
        value={key}
        onChange={(e) => {
          const k = e.target.value as PeriodKey
          setKey(k)
          onChange(periodRange(k, custom))
        }}
        className="h-10 rounded-xl border-[1.5px] border-[#6C2BD9] bg-white px-3 text-sm font-semibold"
      >
        <option value="week">Minggu ini</option>
        <option value="month">Bulan ini</option>
        <option value="quarter">3 bulan terakhir</option>
        <option value="year">Tahun ini</option>
        <option value="custom">Rentang tanggal…</option>
      </select>
      {key === 'custom' && (
        <>
          <input type="date" aria-label="Dari tanggal" className={`${inputClass} h-10 w-40`} value={custom.from} onChange={(e) => {
            const next = { ...custom, from: e.target.value }
            setCustom(next)
            onChange(periodRange('custom', next))
          }} />
          <input type="date" aria-label="Sampai tanggal" className={`${inputClass} h-10 w-40`} value={custom.to} onChange={(e) => {
            const next = { ...custom, to: e.target.value }
            setCustom(next)
            onChange(periodRange('custom', next))
          }} />
        </>
      )}
    </div>
  )
}
