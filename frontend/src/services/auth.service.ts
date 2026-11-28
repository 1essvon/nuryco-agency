
import api from '@/lib/api'

export interface AuthUser {
  id: string
  name: string
  email: string
  role: 'FOUNDER' | 'MANAGEMENT' | 'FREELANCER'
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
  user: AuthUser
}

const authService = {
  // Login
  async login(email: string, password: string): Promise<AuthUser> {
    const response = await api.post<LoginResponse>('/auth/login', {
      email,
      password,
    })

    const { token, user } = response.data.data

    localStorage.setItem('nuryco_token', token)

    return user
  },

  // Ambil profil user yang sedang login
  async getMe(): Promise<AuthUser> {
    const response = await api.get<MeResponse>('/auth/me')

    return response.data.user
  },

  // Logout
  logout(): void {
    localStorage.removeItem('nuryco_token')
  },

  // Cek apakah token tersedia
  isAuthenticated(): boolean {
    return !!localStorage.getItem('nuryco_token')
  },
}

export default authService
