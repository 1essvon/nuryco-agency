
import {
  BarChart3,
  CalendarDays,
  ClipboardCheck,
  Clock3,
  FileText,
  Folder,
  KanbanSquare,
  LayoutDashboard,
  Link2,
  LogOut,
  Settings,
  User,
  type LucideIcon,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/useAuth'
import nurycoLogo from '@/assets/nuryco-logo.png'

interface NavItem {
  label: string
  path: string
  icon: LucideIcon
  /** Other paths that keep this item highlighted. */
  also?: string[]
  children?: Array<{ label: string; path: string }>
}

// Navigation follows the Figma Hi-Fi v2 sidebars per role.
const founderNavigation: NavItem[] = [
  { label: 'Dasbor', path: '/dashboard', icon: LayoutDashboard },
  {
    label: 'Pemantauan',
    path: '/monitoring',
    icon: KanbanSquare,
    children: [
      { label: 'Kanban', path: '/monitoring' },
      { label: 'Kalender', path: '/calendar' },
    ],
  },
  {
    label: 'Konten dan Brief',
    path: '/content',
    icon: Folder,
    children: [
      { label: 'Proyek Cabang', path: '/projects' },
      { label: 'Brief', path: '/content' },
      { label: 'Daftar Tugas', path: '/tasks' },
      { label: 'Klien', path: '/clients' },
    ],
  },
  {
    label: 'Review dan Revisi',
    path: '/reviews',
    icon: ClipboardCheck,
    children: [
      { label: 'Antrean Review', path: '/reviews' },
      { label: 'Eskalasi', path: '/escalations' },
    ],
  },
  // Rekap Gaji is a tab inside Laporan Progres (MH-16 / FH-15).
  { label: 'Laporan Progres', path: '/reports', icon: BarChart3, also: ['/payroll'] },
  { label: 'Aset', path: '/assets', icon: Link2 },
  {
    label: 'Pengaturan',
    path: '/users',
    icon: Settings,
    children: [
      { label: 'Pengguna', path: '/users' },
      { label: 'Aturan', path: '/rules' },
      { label: 'Profil', path: '/settings' },
    ],
  },
]

const managerNavigation: NavItem[] = [
  { label: 'Dasbor Status Proyek', path: '/dashboard', icon: LayoutDashboard },
  {
    label: 'Pemantauan',
    path: '/monitoring',
    icon: KanbanSquare,
    children: [
      { label: 'Kanban', path: '/monitoring' },
      { label: 'Kalender', path: '/calendar' },
      { label: 'Notifikasi', path: '/notifications' },
    ],
  },
  {
    label: 'Proyek Cabang',
    path: '/projects',
    icon: Folder,
    children: [
      { label: 'Proyek', path: '/projects' },
      { label: 'Daftar Tugas', path: '/tasks' },
      { label: 'Klien', path: '/clients' },
    ],
  },
  { label: 'Brief dan Template', path: '/content', icon: FileText },
  {
    label: 'Review dan Revisi',
    path: '/reviews',
    icon: ClipboardCheck,
    children: [
      { label: 'Antrean Review', path: '/reviews' },
      { label: 'Eskalasi', path: '/escalations' },
    ],
  },
  // Rekap Gaji is a tab inside Laporan Progres (MH-16 / FH-15).
  { label: 'Laporan Progres', path: '/reports', icon: BarChart3, also: ['/payroll'] },
  { label: 'Aset', path: '/assets', icon: Link2 },
  { label: 'Profil', path: '/settings', icon: User },
]

const freelancerNavigation: NavItem[] = [
  { label: 'Tugas Saya', path: '/freelancer/tasks', icon: Folder },
  { label: 'Kalender', path: '/freelancer/calendar', icon: CalendarDays },
  { label: 'Brief', path: '/freelancer/briefs', icon: FileText },
  { label: 'Aset', path: '/freelancer/assets', icon: Link2 },
  { label: 'Laporan Progres', path: '/freelancer/report', icon: BarChart3 },
  { label: 'Riwayat', path: '/freelancer/history', icon: Clock3 },
  { label: 'Profil', path: '/settings', icon: User },
]

function matches(pathname: string, path: string) {
  return pathname === path || (path !== '/dashboard' && pathname.startsWith(`${path}/`))
}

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

export default function Sidebar() {
  const rawLocation = useLocation()
  // Task detail pages belong to Pemantauan (Figma FH-04 breadcrumb).
  const location = {
    pathname: /^\/tasks\/[^/]+/.test(rawLocation.pathname) ? '/monitoring' : rawLocation.pathname,
  }
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const navigation =
    user?.role === 'FREELANCER'
      ? freelancerNavigation
      : user?.role === 'MANAGEMENT'
        ? managerNavigation
        : founderNavigation

  const userName = user?.name || 'User'
  const userRole =
    user?.role === 'FOUNDER'
      ? 'Founder'
      : user?.role === 'MANAGEMENT'
        ? 'Manajer'
        : user?.role === 'FREELANCER'
          ? 'Freelancer'
          : 'User'

  async function handleLogout() {
    let logoutUnconfirmed = false

    try {
      await logout()
    } catch {
      logoutUnconfirmed = true
      console.error('Server-side logout could not be confirmed; local token was cleared.')
    } finally {
      navigate(
        logoutUnconfirmed ? '/login?logout=unconfirmed' : '/login',
        { replace: true },
      )
    }
  }

  return (
    <aside className="flex w-[240px] shrink-0 flex-col self-stretch bg-[#F8F9FA]">
      {/* Logo */}
      <div className="flex h-[68px] items-center gap-3 px-6">
        <img
          src={nurycoLogo}
          alt="Nuryco"
          className="h-10 w-10 rounded-xl object-cover"
        />

        <span className="font-[Montserrat,sans-serif] text-sm font-semibold text-[#1E293B]">
          Nuryco
        </span>
      </div>

      {/* Navigation */}
      <nav className="mt-4 flex flex-col gap-1 px-4" aria-label="Navigasi utama">
        {navigation.map((item) => {
          const Icon = item.icon
          const groupActive =
            matches(location.pathname, item.path) ||
            !!item.also?.some((p) => matches(location.pathname, p)) ||
            !!item.children?.some((child) => matches(location.pathname, child.path))
          const isActive = groupActive && !item.children

          return (
            <div key={item.label}>
              <Link
                to={item.path}
                aria-current={isActive ? 'page' : undefined}
                className={`flex h-11 items-center gap-3 rounded-xl px-4 transition-colors ${
                  groupActive
                    ? 'bg-[#F3EEFD] text-[#6C2BD9]'
                    : 'text-[#64748B] hover:bg-[#F1F3F5] hover:text-[#1E293B]'
                }`}
              >
                <Icon size={20} strokeWidth={1.8} />
                <span className={`text-sm leading-[22px] ${groupActive ? 'font-semibold' : 'font-normal'}`}>
                  {item.label}
                </span>
              </Link>
              {item.children && groupActive && (
                <div className="mt-1 flex flex-col gap-1 pl-5">
                  {item.children.map((child) => {
                    const childActive = matches(location.pathname, child.path)
                    return (
                      <Link
                        key={child.path}
                        to={child.path}
                        aria-current={childActive ? 'page' : undefined}
                        className={`flex h-9 items-center gap-3 rounded-lg px-3 text-[13px] ${
                          childActive ? 'bg-white font-semibold text-[#6C2BD9]' : 'text-[#64748B] hover:text-[#1E293B]'
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${childActive ? 'bg-[#6C2BD9]' : 'bg-[#E5E7EB]'}`} />
                        {child.label}
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      {/* User Profile */}
      <div className="mt-auto px-6 pb-7">
        <div className="mb-4 h-px w-full bg-[#E5E7EB]" />

        <div className="flex items-center gap-3">
          {/* Avatar */}
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#BDA6F8] font-[Montserrat,sans-serif] text-sm font-semibold text-[#4C1D95]">
            {getInitials(userName)}
          </div>

          {/* User Information */}
          <div className="min-w-0 flex-1">
            <p className="truncate font-[Montserrat,sans-serif] text-sm font-semibold leading-[22px] text-[#1E293B]">
              {userName}
            </p>

            <p className="font-[Montserrat,sans-serif] text-xs leading-[18px] text-[#64748B]">
              {userRole}
            </p>
          </div>

          {/* Logout */}
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Keluar"
            title="Keluar"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#EDE9FE] hover:text-[#6C2BDA]"
          >
            <LogOut size={18} strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </aside>
  )
}
