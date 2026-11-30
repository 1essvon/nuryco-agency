
import {
  Activity,
  Building2,
  ClipboardCheck,
  Folder,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Settings,
  Users,
  ClipboardList,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/useAuth'
import nurycoLogo from '@/assets/nuryco-logo.png'

const founderNavigation = [
  {
    label: 'Dasbor',
    path: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    label: 'Manajemen Project',
    path: '/projects',
    icon: FolderKanban,
  },
  {
    label: 'Manajemen Client',
    path: '/clients',
    icon: Building2,
  },
  {
    label: 'Manajemen Freelancer',
    path: '/freelancers',
    icon: Users,
  },
  {
    label: 'Manajemen Task',
    path: '/tasks',
    icon: ClipboardList,
  },
  {
    label: 'Pemantauan',
    path: '/monitoring',
    icon: Activity,
  },
  {
    label: 'Konten dan Brief',
    path: '/content',
    icon: Folder,
  },
  {
    label: 'Review dan Revisi',
    path: '/reviews',
    icon: ClipboardCheck,
  },
  {
    label: 'Pengaturan',
    path: '/settings',
    icon: Settings,
  },
]

const freelancerNavigation = [
  {
    label: 'Tugas Saya',
    path: '/freelancer/tasks',
    icon: ClipboardList,
  },
  {
    label: 'Pengaturan',
    path: '/settings',
    icon: Settings,
  },
]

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
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const navigation =
    user?.role === 'FREELANCER'
      ? freelancerNavigation
      : founderNavigation

  const userName = user?.name || 'User'
  const userRole =
    user?.role === 'FOUNDER'
      ? 'Founder'
      : user?.role === 'MANAGEMENT'
        ? 'Management'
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
    <aside className="flex h-full w-[240px] shrink-0 flex-col bg-[#F8F9FA]">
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

          const isActive =
            location.pathname === item.path ||
            (item.path !== '/dashboard' &&
              location.pathname.startsWith(`${item.path}/`))

          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex h-11 items-center gap-3 rounded-xl px-4 transition-colors ${
                isActive
                  ? 'bg-[#F3EEFD] text-[#6C2BDA]'
                  : 'text-[#64748B] hover:bg-[#F1F3F5] hover:text-[#1E293B]'
              }`}
            >
              <Icon size={20} strokeWidth={1.8} />

              <span
                className={`font-[Montserrat,sans-serif] text-sm leading-[22px] ${
                  isActive ? 'font-semibold' : 'font-normal'
                }`}
              >
                {item.label}
              </span>
            </Link>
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
