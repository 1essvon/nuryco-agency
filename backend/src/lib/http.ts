import type { NextFunction, Request, RequestHandler, Response } from 'express'
import { Prisma } from '@prisma/client'
import type { z } from 'zod'

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message)
  }
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function uuidParam(req: Request, name = 'id', label = 'ID'): string {
  const value = String(req.params[name] ?? '')
  if (!UUID_RE.test(value)) throw new HttpError(400, `${label} tidak valid`)
  return value
}

export function parseBody<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data ?? {})
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new HttpError(400, issue?.message || 'Data tidak valid', {
      errors: result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    })
  }
  return result.data
}

export function currentUser(req: Request) {
  if (!req.authUser) throw new HttpError(401, 'Authentication required')
  return req.authUser
}

/**
 * Wraps an async handler: HttpError -> its status, Prisma unique violation ->
 * 409, anything else -> logged 500 with a generic message.
 */
export function handler(
  label: string,
  fn: (req: Request, res: Response) => Promise<unknown>,
): RequestHandler {
  return async (req: Request, res: Response, _next: NextFunction) => {
    try {
      await fn(req, res)
    } catch (error) {
      if (error instanceof HttpError) {
        return res.status(error.status).json({ success: false, message: error.message, ...error.extra })
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return res.status(409).json({ success: false, message: 'Data sudah ada (duplikat)' })
      }
      console.error(`${label} error:`, error)
      return res.status(500).json({ success: false, message: `Gagal ${label}` })
    }
  }
}

export function startOfToday(now = new Date()): Date {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  return d
}
