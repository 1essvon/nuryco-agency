import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import axios from 'axios'
import authService, { type AuthUser } from '@/services/auth.service'

interface AuthContextType {
  user: AuthUser | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (email: string, password: string) => Promise<AuthUser>
  updateProfile: (name: string) => Promise<AuthUser>
  changePassword: (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string,
  ) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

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
          error.response?.status === 401
        ) {
          authService.logout()
        }

        setUser(null)
      } finally {
        setIsLoading(false)
      }
    }

    checkAuth()
  }, [])

  // Login
  const login = async (email: string, password: string) => {
    const loggedInUser = await authService.login(email, password)
    setUser(loggedInUser)

    return loggedInUser
  }

  // Update profil user
  const updateProfile = async (name: string) => {
    const updatedUser = await authService.updateProfile(name)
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
  const logout = () => {
    authService.logout()
    setUser(null)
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

// Custom hook untuk mengakses Auth Context
export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }

  return context
}