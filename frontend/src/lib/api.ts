import axios from 'axios'
import { clearAuthToken, getAuthToken } from '@/services/token-storage'

const api = axios.create({
  baseURL: import.meta.env.DEV ? 'http://localhost:5000/api' : 'https://nurycoagency.vercel.app/api',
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
