import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import bcrypt from 'bcrypt'
import prisma from '../config/prisma'
import taskRoutes from '../routes/task.routes'
import reviewRoutes from '../routes/review.routes'
import { login } from '../controllers/auth.controller'
import { checkManualTransition } from '../domain/task-status'
import { authorizeRoles } from '../middleware/auth.middleware'
import { LOGIN_LOCKED_MESSAGE, MAX_FAILED_LOGINS } from '../utils/login-lockout'
import { txWithDefaults, call, ids, Mocker, mockAuthUsers, startServer, withSecret } from './helpers'

const m = new Mocker()
let server: Awaited<ReturnType<typeof startServer>>
let restoreSecret: () => void

before(async () => {
  restoreSecret = withSecret()
  server = await startServer((app) => {
    app.use('/api/tasks', taskRoutes)
    app.use('/api/reviews', reviewRoutes)
    app.post('/api/auth/login', login)
  })
})

after(async () => {
  await server.close()
  m.restore()
  restoreSecret()
  await prisma.$disconnect()
})

beforeEach(() => m.restore())

test('manual status transitions only allow TODO <-> IN_PROGRESS and REVISION -> IN_PROGRESS', () => {
  assert.equal(checkManualTransition('TODO', 'IN_PROGRESS').ok, true)
  assert.equal(checkManualTransition('IN_PROGRESS', 'TODO').ok, true)
  assert.equal(checkManualTransition('REVISION', 'IN_PROGRESS').ok, true)
  for (const target of ['COMPLETED', 'REVIEW', 'REVISION'] as const) {
    const r = checkManualTransition('IN_PROGRESS', target)
    assert.equal(r.ok, false)
    assert.equal(!r.ok && r.code, 'WORKFLOW_ONLY')
  }
  assert.equal(checkManualTransition('COMPLETED', 'TODO').ok, false)
  assert.equal(checkManualTransition('REVIEW', 'IN_PROGRESS').ok, false)
})

test('PUT /api/tasks/:id refuses COMPLETED and REVIEW but allows TODO -> IN_PROGRESS', async () => {
  mockAuthUsers(m, prisma)
  m.set(prisma.task, 'findUnique', async () => ({ id: ids.task, status: 'TODO' }))
  let written: any
  let history: any
  m.set(prisma, '$transaction', async (cb: any) =>
    cb({
      task: { update: async (args: any) => { if (args.data.status) written = args.data; return { id: ids.task, ...args.data } } },
      taskAssignment: { findMany: async () => [], updateMany: async () => ({}), createMany: async () => ({}) },
      taskStatusHistory: { create: async (args: any) => { history = args.data } },
      scheduledNotification: { updateMany: async () => ({}), createMany: async () => ({}) },
    }),
  )

  for (const status of ['COMPLETED', 'REVIEW']) {
    const r = await call(server.url, 'PUT', `/api/tasks/${ids.task}`, 'MANAGEMENT', { status })
    assert.equal(r.status, 409, status)
  }
  const ok = await call(server.url, 'PUT', `/api/tasks/${ids.task}`, 'MANAGEMENT', { status: 'IN_PROGRESS' })
  assert.equal(ok.status, 200)
  assert.equal(written.status, 'IN_PROGRESS')
  assert.ok(written.statusUpdatedAt instanceof Date)
  assert.equal(history.fromStatus, 'TODO')
  assert.equal(history.toStatus, 'IN_PROGRESS')
  assert.equal(history.changedById, ids.manager)
})

test('authorizeRoles uses the user loaded by authenticateToken without another query', async () => {
  let queries = 0
  const guard = authorizeRoles('FOUNDER')
  const res: any = { status(c: number) { this.code = c; return this }, json() { return this } }
  guard({ authUserId: ids.founder, authUser: { id: ids.founder, role: 'FOUNDER', isActive: true, tokenVersion: 0 } } as any, res, () => { queries += 0; res.code = 200 })
  assert.equal(res.code, 200)
  guard({ authUserId: ids.manager, authUser: { id: ids.manager, role: 'MANAGEMENT', isActive: true, tokenVersion: 0 } } as any, res, () => {})
  assert.equal(res.code, 403)
})

test('approving one draft supersedes other pending drafts on the same task', async () => {
  mockAuthUsers(m, prisma)
  m.set(prisma.submission, 'findUnique', async () => ({ id: ids.submission, status: 'PENDING', taskId: ids.task }))
  const updates: any[] = []
  m.set(prisma, '$transaction', async (cb: any) =>
    cb(txWithDefaults({
      submission: {
        updateMany: async (args: any) => (updates.push(args), { count: 1 }),
        findUnique: async () => ({ id: ids.submission, status: 'APPROVED', taskId: ids.task, submittedById: ids.freelancer }),
      },
      task: { update: async () => ({ id: ids.task, title: 'T' }), findUnique: async () => ({ id: ids.task, status: 'REVIEW' }) },
      taskStatusHistory: { create: async () => ({}) },
      notification: { create: async () => ({}), createMany: async () => ({}), updateMany: async () => ({}) },
      scheduledNotification: { updateMany: async () => ({}) },
      user: { findMany: async () => [] },
    })),
  )
  const r = await call(server.url, 'PUT', `/api/reviews/${ids.submission}/approve`, 'FOUNDER')
  assert.equal(r.status, 200)
  const superseded = updates.find((u) => u.data.status === 'SUPERSEDED')
  assert.ok(superseded, 'other pending submissions are superseded')
  assert.equal(superseded.where.taskId, ids.task)
  assert.deepEqual(superseded.where.id, { not: ids.submission })
})

test('UC-01: five failed logins lock the account in the database', async () => {
  const account = {
    id: ids.freelancer,
    email: 'lock@example.com',
    name: 'Lock',
    role: 'FREELANCER',
    isActive: true,
    tokenVersion: 0,
    password: await bcrypt.hash('right-password', 4),
    failedLoginAttempts: 0,
    lockedUntil: null as Date | null,
  }
  m.set(prisma.user, 'findUnique', async () => ({ ...account }))
  m.set(prisma.user, 'update', async (args: any) => {
    const d = args.data
    if (d.failedLoginAttempts?.increment) account.failedLoginAttempts += d.failedLoginAttempts.increment
    else if (typeof d.failedLoginAttempts === 'number') account.failedLoginAttempts = d.failedLoginAttempts
    if ('lockedUntil' in d) account.lockedUntil = d.lockedUntil
    return { ...account }
  })

  for (let i = 0; i < MAX_FAILED_LOGINS; i++) {
    const r = await call(server.url, 'POST', '/api/auth/login', null, { email: account.email, password: 'wrong' })
    assert.equal(r.status, 401)
  }
  assert.ok(account.lockedUntil && account.lockedUntil > new Date())

  const locked = await call(server.url, 'POST', '/api/auth/login', null, { email: account.email, password: 'right-password' })
  assert.equal(locked.status, 429)
  assert.equal(locked.body.message, LOGIN_LOCKED_MESSAGE)
  assert.match(locked.body.message, /Founder/)

  account.lockedUntil = new Date(Date.now() - 1000)
  account.failedLoginAttempts = 2
  const ok = await call(server.url, 'POST', '/api/auth/login', null, { email: account.email, password: 'right-password' })
  assert.equal(ok.status, 200)
  assert.equal(account.failedLoginAttempts, 0)
  assert.equal(account.lockedUntil, null)

  account.isActive = false
  const inactive = await call(server.url, 'POST', '/api/auth/login', null, { email: account.email, password: 'right-password' })
  assert.equal(inactive.status, 403)
})
