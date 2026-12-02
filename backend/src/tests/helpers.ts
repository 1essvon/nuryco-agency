import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import express from 'express'
import jwt from 'jsonwebtoken'

export const TEST_SECRET = 'helper-test-secret-that-is-long-enough-to-sign-tokens'

export const ids = {
  founder: '11111111-1111-4111-8111-111111111111',
  manager: '22222222-2222-4222-8222-222222222222',
  freelancer: '33333333-3333-4333-8333-333333333333',
  freelancer2: '44444444-4444-4444-8444-444444444444',
  task: '55555555-5555-4555-8555-555555555555',
  project: '66666666-6666-4666-8666-666666666666',
  submission: '77777777-7777-4777-8777-777777777777',
  other: '88888888-8888-4888-8888-888888888888',
}

export type Role = 'FOUNDER' | 'MANAGEMENT' | 'FREELANCER'

export const roleUser: Record<Role, { id: string; role: Role; isActive: boolean; tokenVersion: number; name: string }> = {
  FOUNDER: { id: ids.founder, role: 'FOUNDER', isActive: true, tokenVersion: 0, name: 'Founder' },
  MANAGEMENT: { id: ids.manager, role: 'MANAGEMENT', isActive: true, tokenVersion: 0, name: 'Manajer' },
  FREELANCER: { id: ids.freelancer, role: 'FREELANCER', isActive: true, tokenVersion: 0, name: 'Freelancer' },
}

export function tokenFor(role: Role): string {
  const u = roleUser[role]
  return jwt.sign({ sub: u.id, role: u.role, tokenVersion: 0 }, TEST_SECRET, {
    expiresIn: '1h',
  })
}

/** Replaces object methods and remembers how to restore them. */
export class Mocker {
  private restorers: Array<() => void> = []

  set(target: object, key: string, value: unknown): void {
    const original = Object.getOwnPropertyDescriptor(target, key)
    Object.defineProperty(target, key, { configurable: true, writable: true, value })
    this.restorers.push(() => {
      if (original) Object.defineProperty(target, key, original)
      else Reflect.deleteProperty(target, key)
    })
  }

  restore(): void {
    for (const r of this.restorers.reverse()) r()
    this.restorers = []
  }
}

export async function startServer(mount: (app: express.Express) => void) {
  const app = express()
  app.use(express.json())
  mount(app)
  const server = app.listen(0)
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}`,
    close: async () => {
      server.close()
      await once(server, 'close')
    },
  }
}

export async function call(
  baseUrl: string,
  method: string,
  path: string,
  role: Role | null,
  body?: unknown,
) {
  const headers: Record<string, string> = {}
  if (role) headers.Authorization = `Bearer ${tokenFor(role)}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let json: any = null
  try {
    json = JSON.parse(text)
  } catch {
    json = text
  }
  return { status: res.status, body: json, headers: res.headers }
}

/** Mocks prisma.user.findUnique so authenticateToken resolves the role users. */
export function mockAuthUsers(m: Mocker, prisma: any, extra?: (args: any) => unknown) {
  m.set(prisma.user, 'findUnique', async (args: any) => {
    const found = Object.values(roleUser).find((u) => u.id === args?.where?.id)
    if (found) return found
    return extra ? extra(args) : null
  })
}

export function withSecret() {
  const original = process.env.JWT_SECRET
  process.env.JWT_SECRET = TEST_SECRET
  return () => {
    if (original === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = original
  }
}

/**
 * Wraps a partial transaction mock so that any model/method not provided is a
 * harmless no-op. Lets tests focus on the calls they assert while the
 * workflow also writes history, notifications and reminder rows.
 */
export function txWithDefaults<T extends object>(partial: T): T {
  const noopModel = new Proxy(
    {},
    {
      get: (_t, method) =>
        async () => {
          if (method === 'findMany') return []
          if (method === 'count') return 0
          if (String(method).endsWith('Many')) return { count: 0 }
          if (method === 'findUnique' || method === 'findFirst') return null
          return {}
        },
    },
  )
  return new Proxy(partial, {
    get(target, model) {
      const provided = (target as Record<string | symbol, unknown>)[model]
      if (provided === undefined) return noopModel
      return new Proxy(provided as object, {
        get(inner, method) {
          const fn = (inner as Record<string | symbol, unknown>)[method]
          return fn ?? (noopModel as Record<string | symbol, unknown>)[method]
        },
      })
    },
  })
}
