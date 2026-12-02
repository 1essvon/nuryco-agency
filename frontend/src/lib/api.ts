import axios from 'axios'
import { clearAuthToken, getAuthToken } from '@/services/token-storage'

export function resolveApiBaseUrl(
  env: { VITE_API_URL?: string; PROD?: boolean } = import.meta.env,
): string {
  const url = env.VITE_API_URL?.trim()
  if (url) return url.replace(/\/+$/, '')
  if (env.PROD) {
    throw new Error(
      'VITE_API_URL belum diatur. Set variabel build VITE_API_URL ke URL HTTPS backend (termasuk /api).',
    )
  }
  return 'http://localhost:5000/api'
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
})

// Request interceptor
api.interceptors.request.use(
  (config) => {
    const token = getAuthToken()

    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }

    return config
  },
  (error) => {
    return Promise.reject(error)
  },
)

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      !error.config?.url?.includes('/auth/login')
    ) {
      clearAuthToken()
      window.dispatchEvent(new Event('nuryco:unauthorized'))
    }

    return Promise.reject(error)
  },
)

export default api
