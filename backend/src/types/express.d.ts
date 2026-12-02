import type { UserRole } from '@prisma/client'

export interface AuthUser {
  id: string
  role: UserRole
  isActive: boolean
  tokenVersion: number
}

declare global {
  namespace Express {
    interface Request {
      authUserId?: string
      authUser?: AuthUser
    }
  }
}

export {}
