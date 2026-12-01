import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import prisma from '../config/prisma'
import userRoutes from '../routes/user.routes'
import settingsRoutes from '../routes/settings.routes'
import freelancerRoutes from '../routes/freelancer.routes'
import { call, ids, Mocker, mockAuthUsers, startServer, withSecret } from './helpers'

const m = new Mocker()
let server: Awaited<ReturnType<typeof startServer>>
let restoreSecret: () => void

before(async () => {
  restoreSecret = withSecret()
  server = await startServer((app) => {
    app.use('/api/users', userRoutes)
    app.use('/api/settings', settingsRoutes)
    app.use('/api/freelancers', freelancerRoutes)
  })
})
after(async () => {
  await server.close()
  m.restore()
  restoreSecret()
  await prisma.$disconnect()
})
beforeEach(() => m.restore())

test('UC-02: only the Founder can manage users and system rules', async () => {
  mockAuthUsers(m, prisma)
  m.set(prisma.user, 'findMany', async () => [])
  m.set(prisma.systemSetting, 'findUnique', async () => null)

  for (const role of ['MANAGEMENT', 'FREELANCER'] as const) {
    assert.equal((await call(server.url, 'GET', '/api/users', role)).status, 403)
    assert.equal((await call(server.url, 'PUT', '/api/settings', role, { reminderH7Enabled: false })).status, 403)
    assert.equal((await call(server.url, 'PATCH', `/api/freelancers/${ids.freelancer}/status`, role, {})).status, 403)
  }
  assert.equal((await call(server.url, 'GET', '/api/users', 'FOUNDER')).status, 200)
  assert.equal((await call(server.url, 'GET', '/api/settings', 'MANAGEMENT')).status, 200)
  assert.equal((await call(server.url, 'GET', '/api/settings', 'FREELANCER')).status, 403)
})

test('UC-02: Founder can create Manager and Freelancer accounts; freelancers need a specialization', async () => {
  mockAuthUsers(m, prisma, () => null)
  let created: any
  m.set(prisma.user, 'create', async (args: any) => ((created = args.data), { id: ids.other, ...args.data }))

  const missingSpec = await call(server.url, 'POST', '/api/users', 'FOUNDER', {
    name: 'Ana', email: 'ana@example.com', password: 'password123', role: 'FREELANCER',
  })
  assert.equal(missingSpec.status, 400)

  const ok = await call(server.url, 'POST', '/api/users', 'FOUNDER', {
    name: 'Ana', email: 'Ana@Example.com', password: 'password123', role: 'FREELANCER',
    specialization: 'EDITOR', phone: '+62 812-3456-7890',
  })
  assert.equal(ok.status, 201)
  assert.equal(created.email, 'ana@example.com')
  assert.equal(created.specialization, 'EDITOR')
  assert.notEqual(created.password, 'password123')

  const manager = await call(server.url, 'POST', '/api/users', 'FOUNDER', {
    name: 'Mira', email: 'mira@example.com', password: 'password123', role: 'MANAGEMENT',
  })
  assert.equal(manager.status, 201)

  const founder = await call(server.url, 'POST', '/api/users', 'FOUNDER', {
    name: 'X', email: 'x@example.com', password: 'password123', role: 'FOUNDER',
  })
  assert.equal(founder.status, 400)
})

test('UC-02: deactivating an account with active tasks warns first', async () => {
  const target = { id: ids.freelancer2, role: 'FREELANCER', isActive: true, name: 'Budi' }
  mockAuthUsers(m, prisma, (args) => (args.where.id === ids.freelancer2 ? target : null))
  m.set(prisma.task, 'findMany', async () => [{ id: ids.task, title: 'Reels', status: 'IN_PROGRESS', deadline: null }])
  let updated = false
  m.set(prisma.user, 'updateMany', async () => ((updated = true), { count: 1 }))

  const warn = await call(server.url, 'PATCH', `/api/users/${ids.freelancer2}/status`, 'FOUNDER', { isActive: false })
  assert.equal(warn.status, 409)
  assert.equal(warn.body.code, 'HAS_ACTIVE_TASKS')
  assert.equal(warn.body.activeTasks.length, 1)
  assert.equal(updated, false)

  const confirmed = await call(server.url, 'PATCH', `/api/users/${ids.freelancer2}/status`, 'FOUNDER', { isActive: false, confirm: true })
  assert.equal(confirmed.status, 200)
  assert.equal(updated, true)

  const self = await call(server.url, 'PATCH', `/api/users/${ids.founder}/status`, 'FOUNDER', { isActive: false })
  assert.equal(self.status, 400)
})

test('FH-16: thresholds are validated and saved by the Founder', async () => {
  mockAuthUsers(m, prisma)
  m.set(prisma.systemSetting, 'findUnique', async () => null)
  let saved: any
  m.set(prisma.systemSetting, 'upsert', async (args: any) => ((saved = args), {}))

  const bad = await call(server.url, 'PUT', '/api/settings', 'FOUNDER', { nearDeadlineDays: 1, criticalDeadlineDays: 2 })
  assert.equal(bad.status, 400)

  const ok = await call(server.url, 'PUT', '/api/settings', 'FOUNDER', { reminderH7Enabled: false, nearDeadlineDays: 4 })
  assert.equal(ok.status, 200)
  assert.equal(ok.body.data.reminderH7Enabled, false)
  assert.equal(ok.body.data.nearDeadlineDays, 4)
  assert.equal(saved.update.updatedById, ids.founder)
})
