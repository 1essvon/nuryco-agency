import { useState, type FormEvent } from 'react'
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom'
import { Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import ProtectedRoute from '@/components/auth/ProtectedRoute'
import DashboardLayout from '@/layouts/DashboardLayout'
import DashboardPage from '@/pages/founder/DashboardPage'
import MonitoringPage from '@/pages/founder/MonitoringPage'
import ContentPage from '@/pages/founder/ContentPage'
import ProjectPage from '@/pages/founder/ProjectPage'
import ClientPage from '@/pages/founder/ClientPage'
import FreelancerPage from '@/pages/founder/FreelancerPage'
import TaskPage from '@/pages/founder/TaskPage'
import ReviewPage from '@/pages/founder/ReviewPage'
import FreelancerTaskPage from '@/pages/freelancer/FreelancerTaskPage'
import SettingsPage from '@/pages/SettingsPage'

import loginPanel from '@/assets/login-panel.png'
import nurycoLogo from '@/assets/nuryco-logo.png'

function HomeRedirect() {
  const { user, isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return <LoadingScreen />
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return (
    <Navigate
      to={user?.role === 'FREELANCER' ? '/freelancer/tasks' : '/dashboard'}
      replace
    />
  )
}

function LoadingScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F3EEFD]">
      <div className="flex flex-col items-center gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#E7DEFE] border-t-[#6C2BDA]" />
        <p className="text-sm text-[#64748B]">Memeriksa sesi...</p>
      </div>
    </main>
  )
}

function LoginPlaceholder() {
  const { user, login, isAuthenticated, isLoading } = useAuth()
  const navigate = useNavigate()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (isLoading) {
    return <LoadingScreen />
  }

  if (isAuthenticated) {
    return (
      <Navigate
        to={user?.role === 'FREELANCER' ? '/freelancer/tasks' : '/dashboard'}
        replace
      />
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (!username.trim() || !password) {
      setError('Nama pengguna dan kata sandi wajib diisi.')
      return
    }

    setIsSubmitting(true)

    try {
      const loggedInUser = await login(username.trim(), password)
      navigate(
        loggedInUser.role === 'FREELANCER'
          ? '/freelancer/tasks'
          : '/dashboard',
        { replace: true },
      )
    } catch (err) {
      const error = err as {
        response?: { status?: number }
        message?: string
      }

      if (error.response?.status === 401) {
        setError(
          'Nama pengguna atau kata sandi tidak sesuai. Periksa kembali data Anda.',
        )
      } else if (!error.response) {
        setError(
          'Tidak dapat terhubung ke server. Periksa koneksi Anda dan coba kembali.',
        )
      } else {
        setError('Terjadi kesalahan. Silakan coba kembali.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#F3EEFD] p-0 font-[Montserrat,sans-serif] md:p-5 lg:p-10">
      {/* Main Container */}
      <div className="mx-auto flex min-h-screen max-w-[1360px] overflow-hidden bg-[#F8F9FA] md:min-h-[calc(100vh-40px)] md:rounded-[32px] lg:min-h-[calc(100vh-80px)] lg:p-6">

        {/* Left Illustration Panel */}
        <section className="hidden h-auto w-[640px] shrink-0 overflow-hidden rounded-[24px] lg:block">
          <img
            src={loginPanel}
            alt="Ilustrasi Nuryco Agency Management System"
            className="h-full w-full object-cover"
          />
        </section>

        {/* Right Login Panel */}
        <section className="flex min-w-0 flex-1 items-center justify-center px-6 py-10 sm:px-10 lg:px-12 xl:px-16">
          <div className="w-full max-w-[440px]">

            {/* Logo - Mobile */}
            <div className="mb-8 lg:hidden">
              <img
                src={nurycoLogo}
                alt="Nuryco"
                className="h-14 w-14 rounded-2xl"
              />
            </div>

            {/* Logo - Desktop */}
            <div className="mb-6 hidden lg:block">
              <img
                src={nurycoLogo}
                alt="Nuryco"
                className="h-14 w-14 rounded-2xl"
              />
            </div>

            {/* Heading */}
            <div className="mb-8">
              <h1 className="text-[26px] font-bold leading-[40px] tracking-[-0.5px] text-[#1E293B] sm:text-[32px]">
                Selamat datang kembali
              </h1>

              <p className="mt-2 text-sm font-normal leading-[22px] text-[#64748B]">
                Masuk dengan akun yang dibuat oleh Founder.
              </p>
            </div>

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-0">

              {/* Username */}
              <div className="mb-[10px]">
                <label
                  htmlFor="username"
                  className="mb-[6px] block text-xs font-semibold leading-[18px] text-[#1E293B]"
                >
                  Nama pengguna
                </label>

                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value)
                    setError('')
                  }}
                  placeholder="Masukkan nama pengguna"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm text-[#1E293B] outline-none transition-colors placeholder:text-[#9CA3AF] focus:border-[#6C2BDA] focus:ring-2 focus:ring-[#6C2BDA]/10"
                  required
                />
              </div>

              {/* Password */}
              <div>
                <label
                  htmlFor="password"
                  className="mb-[6px] block text-xs font-semibold leading-[18px] text-[#1E293B]"
                >
                  Kata sandi
                </label>

                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value)
                      setError('')
                    }}
                    placeholder="Masukkan kata sandi"
                    className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-4 pr-12 text-sm text-[#1E293B] outline-none transition-colors placeholder:text-[#9CA3AF] focus:border-[#6C2BDA] focus:ring-2 focus:ring-[#6C2BDA]/10"
                    required
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((previous) => !previous)}
                    aria-label={
                      showPassword
                        ? 'Sembunyikan kata sandi'
                        : 'Tampilkan kata sandi'
                    }
                    className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[#64748B] transition-colors hover:bg-[#F3F4F6]"
                  >
                    {showPassword ? (
                      <EyeOff size={20} strokeWidth={1.8} />
                    ) : (
                      <Eye size={20} strokeWidth={1.8} />
                    )}
                  </button>
                </div>
              </div>

              {/* Remember Me & Forgot Password */}
              <div className="mt-6 flex items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(event) => setRememberMe(event.target.checked)}
                    className="h-5 w-5 cursor-pointer rounded-[7px] border border-[#E5E7EB] accent-[#6C2BDA]"
                  />

                  <span className="text-sm font-normal text-[#64748B]">
                    Ingat saya
                  </span>
                </label>

                <span className="cursor-pointer text-sm font-semibold text-[#6C2BDA]">
                  Lupa kata sandi?
                </span>
              </div>

              {/* Error Message */}
              {error && (
                <div
                  role="alert"
                  className="mt-5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm leading-5 text-[#B91C1C]"
                >
                  {error}
                </div>
              )}

              {/* Login Button */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-8 flex h-[52px] w-full items-center justify-center rounded-full bg-[#6C2BDA] text-sm font-bold text-white transition-colors hover:bg-[#5B21B6] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    Memproses...
                  </span>
                ) : (
                  'Masuk'
                )}
              </button>
            </form>

            {/* Account Information */}
            <div className="mt-8 flex min-h-[72px] items-start gap-3 rounded-2xl bg-[#F3EEFD] px-5 py-[14px]">
              <LockKeyhole
                size={24}
                strokeWidth={1.8}
                className="mt-1 shrink-0 text-[#6C2BDA]"
              />

              <p className="text-xs font-medium leading-[18px] text-[#1E293B]">
                Belum punya akun? Hubungi Founder untuk dibuatkan akun.
                Pendaftaran mandiri tidak tersedia.
              </p>
            </div>

          </div>
        </section>
      </div>
    </main>
  )
}

function UnauthorizedPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6">
      <h1 className="text-2xl font-bold">403 - Unauthorized</h1>
      <p>Anda tidak memiliki izin untuk mengakses halaman ini.</p>
      <a href="/dashboard" className="underline">
        Kembali ke Dashboard
      </a>
    </main>
  )
}

function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3">
      <h1 className="text-2xl font-bold">404 - Halaman tidak ditemukan</h1>
      <a href="/" className="underline">
        Kembali ke halaman utama
      </a>
    </main>
  )
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPlaceholder />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      <Route element={<ProtectedRoute allowedRoles={['FOUNDER', 'MANAGEMENT']} />}>
        <Route element={<DashboardLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/monitoring" element={<MonitoringPage />} />
          <Route path="/content" element={<ContentPage />} />
          <Route path="/projects" element={<ProjectPage />} />
          <Route path="/clients" element={<ClientPage />} />
          <Route path="/freelancers" element={<FreelancerPage />} />
          <Route path="/tasks" element={<TaskPage />} />
          <Route path="/reviews" element={<ReviewPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['FREELANCER']} />}>
        <Route element={<DashboardLayout />}>
          <Route path="/freelancer/tasks" element={<FreelancerTaskPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App