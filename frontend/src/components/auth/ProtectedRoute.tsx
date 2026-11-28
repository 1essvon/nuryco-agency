import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import type { AuthUser } from '@/services/auth.service'

interface ProtectedRouteProps {
  allowedRoles?: AuthUser['role'][]
}

export default function ProtectedRoute({
  allowedRoles,
}: ProtectedRouteProps) {
  const { user, isAuthenticated, isLoading } = useAuth()

  // Tunggu proses pengecekan sesi selesai
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p>Memeriksa autentikasi...</p>
      </div>
    )
  }

  // Jika belum login, arahkan ke halaman login
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  // Jika role tidak memiliki izin
  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />
  }

  // Jika lolos semua pemeriksaan
  return <Outlet />
}