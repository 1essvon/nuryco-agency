import { useState } from 'react'
import { inputClass } from '@/components/ui/kit'
import { toDateInput } from '@/lib/format'
import { periodRange, type PeriodKey } from '@/lib/period'
import SelectMenu from '@/components/ui/SelectMenu'

/** Dropdown "Filter Periode" (Figma overlay 333:10921). */
export function PeriodSelect({ onChange }: { onChange: (range: { from: string; to: string }) => void }) {
  const [key, setKey] = useState<PeriodKey>('month')
  const [custom, setCustom] = useState(() => {
    const today = toDateInput(new Date())
    return { from: today, to: today }
  })
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SelectMenu
        label="Periode"
        heading="Pilih periode"
        value={key}
        onChange={(v) => {
          const k = v as PeriodKey
          setKey(k)
          onChange(periodRange(k, custom))
        }}
        options={[
          { value: 'week', label: 'Minggu ini' },
          { value: 'month', label: 'Bulan ini' },
          { value: 'quarter', label: '3 bulan terakhir' },
          { value: 'year', label: 'Tahun ini' },
          { value: 'custom', label: 'Rentang tanggal…' },
        ]}
      />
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
