import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { cx } from '@/lib/cx'

export interface SelectOption {
  value: string
  label: string
}

/**
 * Overlay dropdown matching the Figma "Dropdown · Filter Cabang / Periode"
 * overlays (329:11009, 333:10921): outlined trigger, card popover, optional
 * search, check mark on the selected option.
 */
export default function SelectMenu({
  value,
  options,
  onChange,
  label,
  searchable,
  heading,
  className,
}: {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  label: string
  searchable?: boolean
  heading?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  const current = options.find((o) => o.value === value)
  const shown = options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <div ref={ref} className={cx('relative', className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen(!open)}
        className="flex h-11 min-w-52 items-center justify-between gap-3 rounded-xl border-[1.5px] border-[#6C2BD9] bg-white px-4 text-sm font-semibold text-[#1E293B]"
      >
        <span className="truncate">{current?.label ?? label}</span>
        <ChevronDown size={18} className={cx('text-[#6C2BD9] transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute left-0 top-12 z-30 w-[260px] rounded-2xl bg-white p-3 shadow-[0_12px_32px_rgba(30,41,59,0.16)]">
          {searchable && (
            <label className="relative mb-2 block">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari…" aria-label={`Cari ${label}`} className="h-10 w-full rounded-xl border border-[#E5E7EB] pl-9 pr-3 text-sm outline-none focus:border-[#6C2BD9]" />
            </label>
          )}
          {heading && <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">{heading}</p>}
          <ul role="listbox" aria-label={label} className="max-h-64 overflow-y-auto">
            {shown.map((o) => (
              <li key={o.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={o.value === value}
                  onClick={() => { onChange(o.value); setOpen(false); setQuery('') }}
                  className={cx('flex h-10 w-full items-center justify-between rounded-xl px-3 text-left text-sm', o.value === value ? 'bg-[#F3EEFD] font-semibold text-[#6C2BD9]' : 'text-[#1E293B] hover:bg-[#F8F9FA]')}
                >
                  {o.label}
                  {o.value === value && <Check size={16} />}
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="px-3 py-2 text-sm text-[#94A3B8]">Tidak ditemukan</li>}
          </ul>
        </div>
      )}
    </div>
  )
}
