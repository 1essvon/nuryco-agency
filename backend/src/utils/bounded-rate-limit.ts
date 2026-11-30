import type { Request, RequestHandler, Response } from 'express'

interface RateLimitEntry {
  hits: number
  resetAt: number
}

const CLEANUP_INTERVAL_MS = 60_000

export interface RateLimitDecision {
  allowed: boolean
  resetAt: number
  release(): void
}

export class BoundedRateLimitStore {
  private readonly entries = new Map<string, RateLimitEntry>()
  private readonly cleanupTimer: ReturnType<typeof setInterval>

  constructor(
    readonly maxEntries: number,
    private readonly now: () => number = Date.now,
  ) {
    if (!Number.isInteger(maxEntries) || maxEntries < 1) {
      throw new Error('maxEntries must be a positive integer')
    }
    this.cleanupTimer = setInterval(
      () => this.cleanupExpired(),
      CLEANUP_INTERVAL_MS,
    )
    this.cleanupTimer.unref()
  }

  get size(): number {
    return this.entries.size
  }

  consume(key: string, windowMs: number, limit: number): RateLimitDecision {
    const now = this.now()
    let entry = this.entries.get(key)
    if (entry && entry.resetAt <= now) {
      this.entries.delete(key)
      entry = undefined
    }

    if (!entry) {
      if (this.entries.size >= this.maxEntries) {
        const oldest = this.entries.keys().next()
        if (!oldest.done) this.entries.delete(oldest.value)
      }

      entry = { hits: 0, resetAt: now + windowMs }
      this.entries.set(key, entry)
    } else {
      this.entries.delete(key)
      this.entries.set(key, entry)
    }

    entry.hits += 1
    const currentEntry = entry
    let released = false

    return {
      allowed: currentEntry.hits <= limit,
      resetAt: currentEntry.resetAt,
      release: () => {
        if (
          released ||
          this.entries.get(key) !== currentEntry ||
          currentEntry.resetAt <= this.now()
        ) {
          return
        }
        released = true
        currentEntry.hits = Math.max(0, currentEntry.hits - 1)
      },
    }
  }

  cleanupExpired(now = this.now()): void {
    for (const [key, entry] of this.entries) {
      if (entry.resetAt <= now) this.entries.delete(key)
    }
  }

  close(): void {
    clearInterval(this.cleanupTimer)
    this.entries.clear()
  }
}

export interface BoundedRateLimitOptions {
  store: BoundedRateLimitStore
  limit: number
  windowMs: number
  keyGenerator: (req: Request, res: Response) => string
  message: string
  skipSuccessfulResponses?: boolean
}

export function createBoundedRateLimitMiddleware(
  options: BoundedRateLimitOptions,
): RequestHandler {
  return (req, res, next) => {
    const key = options.keyGenerator(req, res)
    const decision = options.store.consume(key, options.windowMs, options.limit)

    if (!decision.allowed) {
      res.setHeader(
        'Retry-After',
        String(Math.max(1, Math.ceil((decision.resetAt - Date.now()) / 1000))),
      )
      return res.status(429).json({
        success: false,
        message: options.message,
      })
    }

    if (options.skipSuccessfulResponses) {
      res.once('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) decision.release()
      })
    }

    next()
  }
}
