import assert from 'node:assert/strict'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import express from 'express'
import type { AddressInfo } from 'node:net'
import bcrypt from 'bcrypt'
import { login } from '../controllers/auth.controller'
import prisma from '../config/prisma'
import { BoundedRateLimitStore } from '../utils/bounded-rate-limit'
import {
  createLoginRateLimitKey,
  createLoginRateLimitMiddleware,
} from '../utils/login-rate-limit'

const knownEmail = 'known@example.com'
const testSecret = 'test-secret-for-account-login-rate-limiting'
const user = {
  id: '603f3f49-0520-46c6-9aa4-68d58bd58f88',
  name: 'Test User',
  email: knownEmail,
  password: '',
  role: 'FOUNDER',
  isActive: true,
  tokenVersion: 0,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
}

let originalFindUnique: typeof prisma.user.findUnique
let originalUpdate: typeof prisma.user.update
let originalJwtSecret: string | undefined
let originalJwtExpiresIn: string | undefined

before(async () => {
  originalJwtSecret = process.env.JWT_SECRET
  originalJwtExpiresIn = process.env.JWT_EXPIRES_IN
  process.env.JWT_SECRET = testSecret
  process.env.JWT_EXPIRES_IN = '1h'
  user.password = await bcrypt.hash('correct-password', 4)
  originalFindUnique = prisma.user.findUnique
  originalUpdate = prisma.user.update
  // The database-backed lockout (UC-01) records failed attempts; these tests
  // exercise the per-instance limiter, so the counter write is a no-op here.
  Object.defineProperty(prisma.user, 'update', {
    configurable: true,
    writable: true,
    value: async () => ({ failedLoginAttempts: 0 }),
  })

  Object.defineProperty(prisma.user, 'findUnique', {
    configurable: true,
    writable: true,
    value: async (args: { where: { email?: string } }) =>
      args.where.email === user.email ? user : null,
  })
})

after(() => {
  Object.defineProperty(prisma.user, 'findUnique', {
    configurable: true,
    writable: true,
    value: originalFindUnique,
  })
  Object.defineProperty(prisma.user, 'update', {
    configurable: true,
    writable: true,
    value: originalUpdate,
  })
  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET
  } else {
    process.env.JWT_SECRET = originalJwtSecret
  }
  if (originalJwtExpiresIn === undefined) {
    delete process.env.JWT_EXPIRES_IN
  } else {
    process.env.JWT_EXPIRES_IN = originalJwtExpiresIn
  }
})

async function createLoginServer(
  windowMs = 15 * 60 * 1000,
  maxEntries = 10_000,
) {
  const app = express()
  app.use(express.json())
  const store = new BoundedRateLimitStore(maxEntries)
  const [prepareKey, limiter] = createLoginRateLimitMiddleware({
    windowMs,
    getSecret: () => testSecret,
    store,
  })
  app.post('/login', prepareKey, limiter, login)

  const server = app.listen(0)
  await once(server, 'listening')
  const address = server.address() as AddressInfo

  return {
    url: `http://127.0.0.1:${address.port}/login`,
    close: async () => {
      server.close()
      store.close()
      await once(server, 'close')
    },
  }
}

function requestLogin(
  url: string,
  email: string,
  headers: Record<string, string> = {},
  password = 'wrong-password',
) {
  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify({ email, password }),
  })
}

function requestLoginBody(url: string, body: unknown) {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

test('rate-limit store keys are deterministic HMACs rather than raw emails', () => {
  const firstKey = createLoginRateLimitKey('person@example.com', testSecret)

  assert.equal(firstKey, createLoginRateLimitKey('person@example.com', testSecret))
  assert.notEqual(firstKey, createLoginRateLimitKey('other@example.com', testSecret))
  assert.match(firstKey, /^[a-f0-9]{64}$/)
  assert.doesNotMatch(firstKey, /person|example\.com/)
  assert.doesNotMatch(firstKey, /correct-password/)
})

test('bounded store evicts least-recently-used keys and cleans expired entries', () => {
  let now = 1_000
  const store = new BoundedRateLimitStore(2, () => now)

  assert.equal(store.consume('account-a', 100, 1).allowed, true)
  assert.equal(store.consume('account-b', 100, 1).allowed, true)
  assert.equal(store.consume('account-a', 100, 1).allowed, false)
  assert.equal(store.consume('account-c', 100, 1).allowed, true)
  assert.equal(store.size, 2)

  // Eviction intentionally permits a new bucket and can weaken active throttles.
  assert.equal(store.consume('account-b', 100, 1).allowed, true)
  assert.equal(store.size, 2)

  now += 100
  store.cleanupExpired()
  assert.equal(store.size, 0)
  assert.equal(store.consume('account-a', 100, 1).allowed, true)
  store.close()
})

test('limits each normalized account to five failed attempts and expires the window', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'] })
  const server = await createLoginServer(150)
  t.after(server.close)

  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal((await requestLogin(server.url, 'window-expiry@example.com')).status, 401)
  }

  const sixthAttempt = await requestLogin(server.url, 'window-expiry@example.com')
  assert.equal(sixthAttempt.status, 429)

  t.mock.timers.tick(150)
  assert.equal((await requestLogin(server.url, 'window-expiry@example.com')).status, 401)
})

test('trims and lowercases email consistently for limiting and authentication', async (t) => {
  const server = await createLoginServer()
  t.after(server.close)

  const validLogin = await fetch(server.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: '  KNOWN@EXAMPLE.COM ',
      password: 'correct-password',
    }),
  })
  assert.equal(validLogin.status, 200)

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const email = attempt % 2 === 0
      ? '  KNOWN@EXAMPLE.COM '
      : 'Known@Example.Com'
    assert.equal((await requestLogin(server.url, email)).status, 401)
  }
  assert.equal((await requestLogin(server.url, knownEmail)).status, 429)
})

test('different account identifiers have independent limits', async (t) => {
  const server = await createLoginServer()
  t.after(server.close)
  const firstEmail = 'first-account@example.com'

  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal((await requestLogin(server.url, firstEmail)).status, 401)
  }
  assert.equal((await requestLogin(server.url, firstEmail)).status, 429)
  assert.equal(
    (await requestLogin(server.url, 'second-account@example.com')).status,
    401,
  )
})

test('invalid email requests are rejected without consuming an account bucket', async (t) => {
  const server = await createLoginServer()
  t.after(server.close)

  for (let attempt = 0; attempt < 7; attempt += 1) {
    assert.equal((await requestLogin(server.url, `invalid-${attempt}`)).status, 400)
  }
  assert.equal((await requestLogin(server.url, knownEmail)).status, 401)
})

test('malformed login payloads are rejected before consuming a valid account quota', async (t) => {
  const server = await createLoginServer()
  t.after(server.close)

  const malformedBodies: unknown[] = [
    { email: knownEmail },
    { email: knownEmail, password: '' },
    { email: knownEmail, password: 42 },
    { email: knownEmail, password: 'x'.repeat(73) },
  ]

  for (const body of malformedBodies) {
    assert.equal((await requestLoginBody(server.url, body)).status, 400)
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal((await requestLogin(server.url, knownEmail)).status, 401)
  }
  assert.equal((await requestLogin(server.url, knownEmail)).status, 429)
})

test('account limiter evicts high-cardinality buckets at its configured capacity', async (t) => {
  const server = await createLoginServer(15 * 60 * 1000, 2)
  t.after(server.close)

  for (const email of ['first@example.com', 'second@example.com']) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      assert.equal((await requestLogin(server.url, email)).status, 401)
    }
  }
  assert.equal((await requestLogin(server.url, 'third@example.com')).status, 401)

  // Capacity eviction is bounded, but a new key can regain an evicted account's quota.
  assert.equal((await requestLogin(server.url, 'first@example.com')).status, 401)
})

test('forwarded IP headers cannot bypass the per-account limit', async (t) => {
  const server = await createLoginServer()
  t.after(server.close)
  const email = 'header-spoof@example.com'
  const spoofedHeaders = (attempt: number) => ({
    'X-Forwarded-For': `198.51.100.${attempt + 1}`,
    'CF-Connecting-IP': `203.0.113.${attempt + 1}`,
    'True-Client-IP': `192.0.2.${attempt + 1}`,
  })

  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal(
      (await requestLogin(server.url, email, spoofedHeaders(attempt))).status,
      401,
    )
  }

  assert.equal(
    (
      await requestLogin(
        server.url,
        email,
        spoofedHeaders(99),
      )
    ).status,
    429,
  )
})

test('rate-limit responses do not disclose whether the account exists', async (t) => {
  const server = await createLoginServer()
  t.after(server.close)
  const knownResponses: Response[] = []
  const unknownResponses: Response[] = []

  for (let attempt = 0; attempt < 6; attempt += 1) {
    knownResponses.push(await requestLogin(server.url, knownEmail))
    unknownResponses.push(
      await requestLogin(server.url, 'not-a-real-account@example.com'),
    )
  }

  assert.equal(knownResponses[5].status, 429)
  assert.equal(unknownResponses[5].status, 429)
  assert.deepEqual(
    await knownResponses[5].json(),
    await unknownResponses[5].json(),
  )
  assert.doesNotMatch(
    JSON.stringify(await (await requestLogin(server.url, knownEmail)).json()),
    /known@example\.com|not-a-real-account/i,
  )
})
