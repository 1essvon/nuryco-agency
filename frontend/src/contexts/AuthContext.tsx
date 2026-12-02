import {
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import axios from 'axios'
import authService, { type AuthUser } from '@/services/auth.service'
import AuthContext, { type AuthContextType } from './auth-context'

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Periksa sesi ketika aplikasi pertama kali dibuka
  useEffect(() => {
    const checkAuth = async () => {
      if (!authService.isAuthenticated()) {
        setIsLoading(false)
        return
      }

      try {
        const currentUser = await authService.getMe()
        setUser(currentUser)
      } catch (error) {
        // Token invalid atau expired
        if (
          axios.isAxiosError(error) &&
          [401, 403].includes(error.response?.status ?? 0)
        ) {
          authService.clearSession()
        }

        setUser(null)
      } finally {
        setIsLoading(false)
      }
    }

    checkAuth()
  }, [])

  useEffect(() => {
    const handleUnauthorized = () => setUser(null)
    window.addEventListener('nuryco:unauthorized', handleUnauthorized)

    return () => {
      window.removeEventListener('nuryco:unauthorized', handleUnauthorized)
    }
  }, [])

  // Login
  const login = async (email: string, password: string, rememberMe = false) => {
    const loggedInUser = await authService.login(email, password, rememberMe)
    setUser(loggedInUser)

    return loggedInUser
  }

  // Update profil user
  const updateProfile = async (name: string, phone?: string | null) => {
    const updatedUser = await authService.updateProfile(name, phone)
    setUser(updatedUser)
    return updatedUser
  }

  // Ganti password user
  const changePassword = async (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string,
  ) => {
    await authService.changePassword(
      currentPassword,
      newPassword,
      confirmPassword,
    )
  }

  // Logout
  const logout = async () => {
    const logoutRequest = authService.logout()
    setUser(null)
    await logoutRequest
  }

  const value: AuthContextType = {
    user,
    isAuthenticated: user !== null,
    isLoading,
    login,
    updateProfile,
    changePassword,
    logout,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}
