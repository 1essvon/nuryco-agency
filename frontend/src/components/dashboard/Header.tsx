
import {
  AlertTriangle,
  Bell,
  Clock3,
  LifeBuoy,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'

function getInitials(name: string) {
  return name
    .trim()
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
}

export default function Header() {
  const { user } = useAuth()
  const initials = getInitials(user?.name || 'Founder')

  return (
    <header className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
      {/* Page Title */}
      <div className="shrink-0">
        <h1 className="font-[Montserrat,sans-serif] text-2xl font-bold leading-8 text-[#1E293B]">
          Dasbor
        </h1>

        <p className="mt-1 font-[Montserrat,sans-serif] text-xs font-medium leading-[18px] text-[#64748B]">
          Pantau status proyek dan tenggat minggu ini
        </p>
      </div>

      {/* Header Actions */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Without Updates */}
        <div className="flex h-[34px] items-center gap-2 rounded-full bg-[#EDE9FE] px-[14px]">
          <Clock3 size={16} className="text-[#6D28D9]" />

          <span className="font-[Montserrat,sans-serif] text-xs font-semibold leading-[18px] text-[#6D28D9]">
            3 Tanpa Pembaruan
          </span>
        </div>

        {/* Need Help */}
        <div className="flex h-[34px] items-center gap-2 rounded-full bg-[#FEF3C7] px-[14px]">
          <LifeBuoy size={16} className="text-[#B45309]" />

          <span className="font-[Montserrat,sans-serif] text-xs font-semibold leading-[18px] text-[#B45309]">
            1 Butuh Bantuan
          </span>
        </div>

        {/* At Risk */}
        <div className="flex h-[34px] items-center gap-2 rounded-full bg-[#FFE4E6] px-[14px]">
          <AlertTriangle size={16} className="text-[#BE123C]" />

          <span className="font-[Montserrat,sans-serif] text-xs font-semibold leading-[18px] text-[#BE123C]">
            2 Berisiko
          </span>
        </div>

        {/* Notifications */}
        <button
          type="button"
          aria-label="Notifikasi"
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#64748B] transition-colors hover:bg-[#F1F3F5]"
        >
          <Bell size={24} strokeWidth={1.8} />

          <span className="absolute right-[9px] top-[8px] h-[10px] w-[10px] rounded-full border-2 border-[#F8F9FA] bg-[#EF4444]" />
        </button>

        {/* User Avatar */}
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#BDA6F8] font-[Montserrat,sans-serif] text-sm font-semibold text-[#4C1D95]"
          title={user?.name || 'Founder'}
        >
          {initials}
        </div>
      </div>
    </header>
  )
}
