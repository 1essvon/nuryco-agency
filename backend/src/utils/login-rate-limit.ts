import { createHmac } from 'node:crypto'
import type { RequestHandler, Response } from 'express'
import { loginSchema } from './auth.validation'
import {
  BoundedRateLimitStore,
  createBoundedRateLimitMiddleware,
} from './bounded-rate-limit'
import { getJwtSecret } from './jwt-secret'
import { LOGIN_LOCKED_MESSAGE } from './login-lockout'

const LOGIN_RATE_LIMIT = 5
const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000
const LOGIN_RATE_LIMIT_MAX_ENTRIES = 10_000
// Same message as the database-backed lockout so responses do not reveal
// which layer (or whether a real account) triggered the block.
const LOGIN_RATE_LIMIT_MESSAGE = LOGIN_LOCKED_MESSAGE

interface LoginRateLimitLocals extends Record<string, unknown> {
  loginRateLimitKey?: string
}

interface LoginRateLimitOptions {
  windowMs?: number
  maxEntries?: number
  getSecret?: () => string
  store?: BoundedRateLimitStore
}

function getLoginRateLimitKey(res: Response): string | undefined {
  return (res.locals as LoginRateLimitLocals).loginRateLimitKey
}

export function createLoginRateLimitKey(email: string, secret: string): string {
  return createHmac('sha256', secret)
    .update('nuryco:login-rate-limit:v1\0')
    .update(email)
    .digest('hex')
}

export function createLoginRateLimitMiddleware(
  options: LoginRateLimitOptions = {},
): [RequestHandler, RequestHandler] {
  const store = options.store ?? new BoundedRateLimitStore(
    options.maxEntries ?? LOGIN_RATE_LIMIT_MAX_ENTRIES,
  )

  const identifyLoginAccount: RequestHandler = (req, res, next) => {
    const parsedLogin = loginSchema.safeParse(req.body)

    if (!parsedLogin.success) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: parsedLogin.error.flatten().fieldErrors,
      })
    }

    try {
      const locals = res.locals as LoginRateLimitLocals
      locals.loginRateLimitKey = createLoginRateLimitKey(
        parsedLogin.data.email,
        (options.getSecret ?? getJwtSecret)(),
      )
      return next()
    } catch (error) {
      return next(error)
    }
  }

  const limiter = createBoundedRateLimitMiddleware({
    store,
    limit: LOGIN_RATE_LIMIT,
    windowMs: options.windowMs ?? LOGIN_RATE_LIMIT_WINDOW_MS,
    skipSuccessfulResponses: true,
    keyGenerator: (_req, res) => {
      const key = getLoginRateLimitKey(res)
      if (!key) throw new Error('Login rate-limit key was not prepared')
      return key
    },
    message: LOGIN_RATE_LIMIT_MESSAGE,
  })

  return [identifyLoginAccount, limiter]
}
