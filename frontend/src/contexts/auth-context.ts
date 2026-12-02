import { createContext } from 'react'
import type { AuthUser } from '@/services/auth.service'

export interface AuthContextType {
  user: AuthUser | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (email: string, password: string, rememberMe?: boolean) => Promise<AuthUser>
  updateProfile: (name: string, phone?: string | null) => Promise<AuthUser>
  changePassword: (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string,
  ) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export default AuthContext
