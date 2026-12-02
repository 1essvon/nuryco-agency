import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import prisma from '../config/prisma'
import briefRoutes from '../routes/brief.routes'
import reviewRoutes from '../routes/review.routes'
import userRoutes from '../routes/user.routes'
import { updateProfile } from '../controllers/auth.controller'
import { authenticateToken } from '../middleware/auth.middleware'
import { call, ids, Mocker, mockAuthUsers, startServer, txWithDefaults, withSecret } from './helpers'

const m = new Mocker()
let server: Awaited<ReturnType<typeof startServer>>
let restoreSecret: () => void
const DAY = 86400000

before(async () => {
  restoreSecret = withSecret()
  server = await startServer((app) => {
    app.use('/api/briefs', briefRoutes)
    app.use('/api/reviews', reviewRoutes)
    app.use('/api/users', userRoutes)
    app.put('/api/auth/profile', authenticateToken, updateProfile)
  })
})
after(async () => {
  await server.close()
  m.restore()
  restoreSecret()
  await prisma.$disconnect()
})
beforeEach(() => m.restore())

const briefId = '99999999-9999-4999-8999-999999999999'

test('Content Planner: new rows become tasks of the brief; rules of UC-05 apply', async () => {
  mockAuthUsers(m, prisma)
  m.set(prisma.brief, 'findUnique', async () => ({ id: briefId, projectId: ids.project, project: { status: 'ACTIVE' } }))
  m.set(prisma.user, 'count', async () => 1)
  m.set(prisma.task, 'findMany', async () => [])
  const effects: string[] = []
  m.set(prisma, '$transaction', async (cb: any) =>
    cb(
      txWithDefaults({
        brief: { update: async (a: any) => effects.push(`columns:${a.data.plannerColumns.length}`) },
        task: {
          create: async (a: any) => (effects.push(`task:${a.data.title}:${a.data.briefId}:${a.data.platform}:${JSON.stringify(a.data.plannerValues)}`), { id: ids.task }),
          findUnique: async () => ({ status: 'TODO', deadline: new Date(Date.now() + 10 * DAY), assignments: [{ userId: ids.freelancer }] }),
        },
        taskStatusHistory: { create: async () => effects.push('history') },
        scheduledNotification: { createMany: async (a: any) => effects.push(`reminders:${a.data.length}`) },
        notification: { createMany: async (a: any) => effects.push(`notify:${a.data[0].type}`) },
      }),
    ),
  )

  const columns = [{ id: 'notes', name: 'Catatan', type: 'TEXT' }]
  const past = await call(server.url, 'PUT', `/api/briefs/${briefId}/planner`, 'MANAGEMENT', {
    columns,
    rows: [{ title: 'Reels', deadline: new Date(Date.now() - 2 * DAY).toISOString() }],
  })
  assert.equal(past.status, 400)
  assert.match(past.body.message, /hari ini/)

  effects.length = 0
  const ok = await call(server.url, 'PUT', `/api/briefs/${briefId}/planner`, 'MANAGEMENT', {
    columns,
    rows: [{
      title: 'Promo Akhir Bulan', platform: 'Instagram', format: 'Reels', freelancerId: ids.freelancer,
      deadline: new Date(Date.now() + 10 * DAY).toISOString(), values: { notes: 'pakai musik', unknown: 'x' },
    }],
  })
  assert.equal(ok.status, 200)
  assert.deepEqual(ok.body.data, { created: 1, updated: 0 })
  assert.deepEqual(effects, [
    'columns:1',
    `task:Promo Akhir Bulan:${briefId}:Instagram:{"notes":"pakai musik"}`,
    'history',
    'reminders:3',
    'notify:TASK_ASSIGNED',
  ])

  const badColumn = await call(server.url, 'PUT', `/api/briefs/${briefId}/planner`, 'MANAGEMENT', { columns: [{ id: 'x', name: 'X', type: 'IMAGE' }] })
  assert.equal(badColumn.status, 400)
  assert.equal((await call(server.url, 'PUT', `/api/briefs/${briefId}/planner`, 'FREELANCER', { rows: [] })).status, 403)
})

test('Content Planner: rows must belong to the brief; inactive freelancers refused', async () => {
  mockAuthUsers(m, prisma)
  m.set(prisma.brief, 'findUnique', async () => ({ id: briefId, projectId: ids.project, project: { status: 'ACTIVE' } }))
  m.set(prisma.task, 'findMany', async () => [])
  m.set(prisma.user, 'count', async () => 0)
  const inactive = await call(server.url, 'PUT', `/api/briefs/${briefId}/planner`, 'FOUNDER', { rows: [{ title: 'A', freelancerId: ids.freelancer2 }] })
  assert.equal(inactive.status, 400)
  m.set(prisma.user, 'count', async () => 1)
  const foreign = await call(server.url, 'PUT', `/api/briefs/${briefId}/planner`, 'FOUNDER', { rows: [{ taskId: ids.task, title: 'A' }] })
  assert.equal(foreign.status, 400)
})

test('FH-11 review queue returns counters, versions and recent decisions', async () => {
  mockAuthUsers(m, prisma)
  m.set(prisma.submission, 'findMany', async (a: any) =>
    a.where.status === 'PENDING'
      ? [{ id: ids.submission, submittedAt: new Date(), taskId: ids.task, submittedBy: { id: ids.freelancer, name: 'A' }, task: { id: ids.task, title: 'Reels' } }]
      : [],
  )
  m.set(prisma.submission, 'count', async (a: any) => (a.where.taskId ? 2 : 5))
  m.set(prisma.task, 'count', async () => 1)
  const r = await call(server.url, 'GET', '/api/reviews/queue', 'MANAGEMENT')
  assert.equal(r.status, 200)
  assert.deepEqual(r.body.data.stats, { pending: 1, inRevision: 1, approvedThisWeek: 5 })
  assert.equal(r.body.data.pending[0].version, 2)
  assert.equal((await call(server.url, 'GET', '/api/reviews/queue', 'FREELANCER')).status, 403)
})

test('Founder resets a password: sessions end and lockout is lifted', async () => {
  mockAuthUsers(m, prisma, () => ({ id: ids.freelancer2 }))
  let data: any
  m.set(prisma.user, 'update', async (a: any) => ((data = a.data), {}))
  assert.equal((await call(server.url, 'POST', `/api/users/${ids.freelancer2}/reset-password`, 'FOUNDER', { password: 'short' })).status, 400)
  const ok = await call(server.url, 'POST', `/api/users/${ids.freelancer2}/reset-password`, 'FOUNDER', { password: 'sementara123' })
  assert.equal(ok.status, 200)
  assert.notEqual(data.password, 'sementara123')
  assert.deepEqual(data.tokenVersion, { increment: 1 })
  assert.equal(data.lockedUntil, null)
  assert.equal((await call(server.url, 'POST', `/api/users/${ids.freelancer2}/reset-password`, 'MANAGEMENT', { password: 'sementara123' })).status, 403)
})

test('Profile accepts a phone number (UML noWA)', async () => {
  mockAuthUsers(m, prisma)
  let data: any
  m.set(prisma.user, 'update', async (a: any) => ((data = a.data), { id: ids.freelancer, ...a.data }))
  const bad = await call(server.url, 'PUT', '/api/auth/profile', 'FREELANCER', { name: 'Ana', phone: 'abc' })
  assert.equal(bad.status, 400)
  const ok = await call(server.url, 'PUT', '/api/auth/profile', 'FREELANCER', { name: 'Ana', phone: '0812 0000 0000' })
  assert.equal(ok.status, 200)
  assert.equal(data.phone, '0812 0000 0000')
})
