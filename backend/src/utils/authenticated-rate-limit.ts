import type { RequestHandler } from 'express'
import {
  BoundedRateLimitStore,
  createBoundedRateLimitMiddleware,
} from './bounded-rate-limit'

const AUTHENTICATED_API_RATE_LIMIT = 300
const AUTHENTICATED_API_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000
const AUTHENTICATED_API_RATE_LIMIT_MAX_ENTRIES = 10_000
const AUTHENTICATED_API_RATE_LIMIT_MESSAGE =
  'Terlalu banyak permintaan. Silakan coba lagi nanti.'

export interface AuthenticatedRateLimitOptions {
  limit?: number
  windowMs?: number
  maxEntries?: number
  store?: BoundedRateLimitStore
}

export function createAuthenticatedUserRateLimitMiddleware(
  options: AuthenticatedRateLimitOptions = {},
): RequestHandler {
  const store = options.store ?? new BoundedRateLimitStore(
    options.maxEntries ?? AUTHENTICATED_API_RATE_LIMIT_MAX_ENTRIES,
  )
  const limiter = createBoundedRateLimitMiddleware({
    store,
    limit: options.limit ?? AUTHENTICATED_API_RATE_LIMIT,
    windowMs: options.windowMs ?? AUTHENTICATED_API_RATE_LIMIT_WINDOW_MS,
    keyGenerator: (req) => {
      if (!req.authUserId) {
        throw new Error('Authenticated user rate limit requires an authenticated user')
      }
      return `user:${req.authUserId}`
    },
    message: AUTHENTICATED_API_RATE_LIMIT_MESSAGE,
  })

  return (req, res, next) => {
    if (!req.authUserId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
    }
    return limiter(req, res, next)
  }
}

export const authenticatedUserRateLimit =
  createAuthenticatedUserRateLimitMiddleware()
