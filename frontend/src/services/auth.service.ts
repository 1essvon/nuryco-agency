
import api from '@/lib/api'
import {
  clearAuthToken,
  getAuthToken,
  hasAuthToken,
  replaceAuthToken,
  storeAuthToken,
} from './token-storage'

export interface AuthUser {
  id: string
  name: string
  email: string
  role: 'FOUNDER' | 'MANAGEMENT' | 'FREELANCER'
  phone?: string | null
  specialization?: 'WRITER' | 'DESIGNER' | 'EDITOR' | null
  isActive?: boolean
  createdAt?: string
}

interface LoginResponse {
  success: boolean
  message: string
  data: {
    token: string
    user: AuthUser
  }
}

interface MeResponse {
  success: boolean
  data: AuthUser
}

interface ProfileResponse {
  success: boolean
  message: string
  data: AuthUser
}

const authService = {
  // Login
  async login(email: string, password: string, rememberMe = false): Promise<AuthUser> {
    const response = await api.post<LoginResponse>('/auth/login', {
      email,
      password,
    })

    const { token, user } = response.data.data

    storeAuthToken(token, rememberMe)

    return user
  },

  // Ambil profil user yang sedang login
  async getMe(): Promise<AuthUser> {
    const response = await api.get<MeResponse>('/auth/me')

    return response.data.data
  },

  // Update profil
  async updateProfile(name: string, phone?: string | null): Promise<AuthUser> {
    const response = await api.put<ProfileResponse>('/auth/profile', {
      name,
      ...(phone !== undefined && { phone }),
    })

    return response.data.data
  },

  // Ganti password
  async changePassword(
    currentPassword: string,
    newPassword: string,
    confirmPassword: string,
  ): Promise<void> {
    const response = await api.put<{ data: { token: string } }>('/auth/change-password', {
      currentPassword,
      newPassword,
      confirmPassword,
    })
    replaceAuthToken(response.data.data.token)
  },

  // Logout
  async logout(): Promise<void> {
    const token = getAuthToken()
    clearAuthToken()

    if (token) {
      await api.post(
        '/auth/logout',
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      )
    }
  },

  // Cek apakah token tersedia
  isAuthenticated(): boolean {
    return hasAuthToken()
  },

  clearSession(): void {
    clearAuthToken()
  },
}

export default authService
