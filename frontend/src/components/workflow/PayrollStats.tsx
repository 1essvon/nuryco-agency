import type { ReactNode } from 'react'

export function StatCard({ icon, bg, value, label }: { icon: ReactNode; bg: string; value: ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-4 rounded-[20px] border-2 border-[#EDE9FE] bg-white p-5">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white ${bg}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-3xl font-bold text-[#1E293B]">{value}</span>
        <span className="text-xs text-[#64748B]">{label}</span>
      </span>
    </div>
  )
}
