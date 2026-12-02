import assert from 'node:assert/strict'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import type { AddressInfo } from 'node:net'
import express from 'express'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcrypt'
import app from '../app'
import prisma from '../config/prisma'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'
import { createAuthenticatedUserRateLimitMiddleware } from '../utils/authenticated-rate-limit'
import { BoundedRateLimitStore } from '../utils/bounded-rate-limit'

const userId = '95e72d46-17de-4e8d-a54b-4b4851d0d003'
const testSecret = 'unit-test-secret-that-is-long-enough-to-sign-tokens'
const user = {
  id: userId,
  name: 'Test User',
  email: 'test@example.com',
  password: '',
  role: 'FOUNDER',
  isActive: true,
  tokenVersion: 0,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
}
const freelancerUser = {
  ...user,
  id: '603f3f49-0520-46c6-9aa4-68d58bd58f88',
  role: 'FREELANCER',
}
const managementUser = {
  ...user,
  id: '703f3f49-0520-46c6-9aa4-68d58bd58f88',
  role: 'MANAGEMENT',
}

let server: ReturnType<typeof app.listen>
let baseUrl: string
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

  Object.defineProperty(prisma.user, 'findUnique', {
    configurable: true,
    writable: true,
    value: async (args: { where: { email?: string; id?: string } }) => {
      if (args.where.email && args.where.email !== user.email) return null
      if (args.where.id === freelancerUser.id) return freelancerUser
      if (args.where.id === managementUser.id) return managementUser
      if (args.where.id && args.where.id !== user.id) return null
      return user
    },
  })

  Object.defineProperty(prisma.user, 'update', {
    configurable: true,
    writable: true,
    value: async (args: {
      data: {
        password?: string
        tokenVersion?: { increment: number }
      }
    }) => {
      if (args.data.password) user.password = args.data.password
      if (args.data.tokenVersion) {
        user.tokenVersion += args.data.tokenVersion.increment
      }
      return user
    },
  })

  server = app.listen(0)
  await once(server, 'listening')
  const address = server.address() as AddressInfo
  baseUrl = `http://127.0.0.1:${address.port}`
})

after(async () => {
  if (server) {
    server.close()
    await once(server, 'close')
  }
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
  await prisma.$disconnect()
})

function issueToken(tokenVersion = user.tokenVersion, role = user.role) {
  return jwt.sign(
    { sub: user.id, role, tokenVersion },
    testSecret,
    { expiresIn: '1h' },
  )
}

test('authentication, role authorization, password invalidation, and logout', async (t) => {
  await t.test('accepts valid login and rejects invalid credentials and inactive users', async () => {
    user.isActive = true
    user.role = 'FOUNDER'
    user.tokenVersion = 0

    const validResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email, password: 'correct-password' }),
    })

    assert.equal(validResponse.status, 200)

    const invalidResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email, password: 'wrong-password' }),
    })
    assert.equal(invalidResponse.status, 401)

    const invalidInputResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', password: '' }),
    })
    assert.equal(invalidInputResponse.status, 400)

    const nonObjectBodyResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'null',
    })
    assert.equal(nonObjectBodyResponse.status, 400)

    const malformedJsonResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{',
    })
    assert.equal(malformedJsonResponse.status, 400)

    user.isActive = false
    const inactiveResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email, password: 'correct-password' }),
    })
    // UC-01: an inactive account with the correct password is told explicitly
    // that it is inactive (403); wrong passwords still get the generic 401.
    assert.equal(inactiveResponse.status, 403)
    user.isActive = true
  })

  await t.test('requires authentication and denies disallowed roles', async () => {
    const anonymousResponse = await fetch(`${baseUrl}/api/auth/me`)
    assert.equal(anonymousResponse.status, 401)

    const invalidTokenResponse = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: 'Bearer invalid-token' },
    })
    assert.equal(invalidTokenResponse.status, 401)

    user.role = 'FREELANCER'
    const freelancerToken = issueToken()
    const forbiddenResponse = await fetch(`${baseUrl}/api/tasks`, {
      headers: { Authorization: `Bearer ${freelancerToken}` },
    })
    assert.equal(forbiddenResponse.status, 403)
    user.role = 'FOUNDER'

    user.isActive = false
    const inactiveTokenResponse = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${issueToken()}` },
    })
    assert.equal(inactiveTokenResponse.status, 401)
    user.isActive = true
  })

  await t.test('invalidates old tokens after password change and logout', async () => {
    user.tokenVersion = 0
    const oldToken = issueToken()

    const passwordResponse = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${oldToken}`,
      },
      body: JSON.stringify({
        currentPassword: 'correct-password',
        newPassword: 'new-correct-password',
        confirmPassword: 'new-correct-password',
      }),
    })
    assert.equal(passwordResponse.status, 200)
    const passwordBody = await passwordResponse.json() as {
      data: { token: string }
    }

    const stalePasswordToken = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${oldToken}` },
    })
    assert.equal(stalePasswordToken.status, 401)

    const replacementToken = passwordBody.data.token
    const validReplacementToken = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${replacementToken}` },
    })
    assert.equal(validReplacementToken.status, 200)

    const logoutResponse = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${replacementToken}` },
    })
    assert.equal(logoutResponse.status, 200)

    const staleLogoutToken = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${replacementToken}` },
    })
    assert.equal(staleLogoutToken.status, 401)
  })
})

test('authenticated API rate limiting follows JWT validation and covers role routes', async (t) => {
  const testApp = express()
  const store = new BoundedRateLimitStore(10)
  const userLimiter = createAuthenticatedUserRateLimitMiddleware({
    limit: 2,
    windowMs: 60_000,
    store,
  })
  testApp.get(
    '/founder',
    authenticateToken,
    userLimiter,
    authorizeRoles('FOUNDER', 'MANAGEMENT'),
    (_req, res) => res.status(200).json({ success: true }),
  )
  testApp.get(
    '/freelancer',
    authenticateToken,
    userLimiter,
    authorizeRoles('FREELANCER'),
    (_req, res) => res.status(200).json({ success: true }),
  )
  testApp.post(
    '/founder-write',
    authenticateToken,
    userLimiter,
    authorizeRoles('FOUNDER', 'MANAGEMENT'),
    (_req, res) => res.status(200).json({ success: true }),
  )

  const testServer = testApp.listen(0)
  await once(testServer, 'listening')
  t.after(async () => {
    testServer.close()
    store.close()
    await once(testServer, 'close')
  })
  const address = testServer.address() as AddressInfo
  const testBaseUrl = `http://127.0.0.1:${address.port}`

  const request = (
    path: string,
    token?: string,
    forwardedHeaders: Record<string, string> = {},
    method = 'GET',
  ) => fetch(`${testBaseUrl}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...forwardedHeaders,
    },
  })

  for (let attempt = 0; attempt < 3; attempt += 1) {
    assert.equal((await request('/founder')).status, 401)
  }
  assert.equal(
    (await request('/founder', 'not-a-valid-token')).status,
    401,
  )
  for (const publicPath of ['/api/health', '/api/auth/health']) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      assert.equal((await fetch(`${baseUrl}${publicPath}`)).status, 200)
    }
  }

  const founderToken = issueToken()
  for (let attempt = 0; attempt < 2; attempt += 1) {
    assert.equal(
      (
        await request('/founder', founderToken, {
          'X-Forwarded-For': `198.51.100.${attempt + 1}`,
          'CF-Connecting-IP': `203.0.113.${attempt + 1}`,
          'True-Client-IP': `192.0.2.${attempt + 1}`,
        })
      ).status,
      200,
    )
  }
  const limitedWriteResponse = await request(
    '/founder-write',
    founderToken,
    {},
    'POST',
  )
  assert.equal(limitedWriteResponse.status, 429)
  assert.ok(limitedWriteResponse.headers.get('retry-after'))
  assert.deepEqual(await limitedWriteResponse.json(), {
    success: false,
    message: 'Terlalu banyak permintaan. Silakan coba lagi nanti.',
  })

  const freelancerToken = jwt.sign(
    { sub: freelancerUser.id, role: freelancerUser.role, tokenVersion: 0 },
    testSecret,
    { expiresIn: '1h' },
  )
  assert.equal((await request('/freelancer', freelancerToken)).status, 200)
  assert.equal((await request('/founder', freelancerToken)).status, 403)
  assert.equal((await request('/freelancer', freelancerToken)).status, 429)

  const managementToken = jwt.sign(
    { sub: managementUser.id, role: managementUser.role, tokenVersion: 0 },
    testSecret,
    { expiresIn: '1h' },
  )
  assert.equal((await request('/founder', managementToken)).status, 200)
})
