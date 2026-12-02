import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import prisma from '../config/prisma'
import taskRoutes from '../routes/task.routes'
import portalRoutes from '../routes/freelancer-portal.routes'
import projectRoutes from '../routes/project.routes'
import calendarRoutes from '../routes/calendar.routes'
import assetRoutes from '../routes/asset.routes'
import escalationRoutes from '../routes/escalation.routes'
import notificationRoutes from '../routes/notification.routes'
import cronRoutes from '../routes/cron.routes'
import { payrollRouter } from '../routes/report.routes'
import { planReminders, rescheduleReminders } from '../domain/deadline-scheduler'
import { runDeadlineNotifications } from '../domain/deadline-runner'
import { requestRevision } from '../domain/review'
import { checkDraftLink } from '../domain/draft-link'
import { summarize, type ReportTask } from '../domain/report'
import { computePayroll, monthRange } from '../domain/payroll'
import { deadlineState } from '../domain/settings'
import { kanbanColumn, taskFlags } from '../domain/task-flags'
import { DEFAULT_SETTINGS } from '../domain/settings'
import { call, ids, Mocker, mockAuthUsers, roleUser, startServer, txWithDefaults, withSecret } from './helpers'

const DAY = 86400000
const m = new Mocker()
let server: Awaited<ReturnType<typeof startServer>>
let restoreSecret: () => void

before(async () => {
  restoreSecret = withSecret()
  server = await startServer((app) => {
    app.use('/api/tasks', taskRoutes)
    app.use('/api/freelancer-portal', portalRoutes)
    app.use('/api/projects', projectRoutes)
    app.use('/api/calendar', calendarRoutes)
    app.use('/api/assets', assetRoutes)
    app.use('/api/escalations', escalationRoutes)
    app.use('/api/notifications', notificationRoutes)
    app.use('/api/cron', cronRoutes)
    app.use('/api/payroll', payrollRouter)
  })
})
after(async () => {
  await server.close()
  m.restore()
  restoreSecret()
  await prisma.$disconnect()
})
beforeEach(() => {
  m.restore()
  m.set(prisma.systemSetting, 'findUnique', async () => null)
})

/** Runs $transaction callbacks against the given partial tx (defaults are no-ops). */
function mockTx(partial: object) {
  m.set(prisma, '$transaction', async (arg: any) =>
    typeof arg === 'function' ? arg(txWithDefaults(partial)) : Promise.all(arg),
  )
}

// ---------------------------------------------------------------- UC-10
test('UC-10: reminders planned at H-7, H-3, H-1 and only those still relevant', () => {
  const now = new Date('2026-12-01T00:00:00Z')
  assert.deepEqual(planReminders(new Date(now.getTime() + 10 * DAY), now).map((r) => r.type), ['H_7', 'H_3', 'H_1'])
  assert.deepEqual(planReminders(new Date(now.getTime() + 4 * DAY), now).map((r) => r.type), ['H_3', 'H_1'])
  assert.deepEqual(planReminders(new Date(now.getTime() + 12 * 3600000), now), [])
  assert.deepEqual(planReminders(null, now), [])
})

test('UC-10: rescheduling cancels pending reminders and recreates them per assignee', async () => {
  const calls: string[] = []
  let created: any[] = []
  const tx = txWithDefaults({
    scheduledNotification: {
      updateMany: async (a: any) => (calls.push(`cancel:${a.where.status}`), { count: 2 }),
      createMany: async (a: any) => ((created = a.data), { count: a.data.length }),
    },
    task: {
      findUnique: async () => ({
        status: 'IN_PROGRESS',
        deadline: new Date(Date.now() + 10 * DAY),
        assignments: [{ userId: ids.freelancer }, { userId: ids.freelancer2 }],
      }),
    },
  })
  const n = await rescheduleReminders(tx as any, ids.task)
  assert.deepEqual(calls, ['cancel:PENDING'])
  assert.equal(n, 6)
  assert.equal(created.filter((r) => r.userId === ids.freelancer2).length, 3)

  created = []
  const done = txWithDefaults({
    scheduledNotification: { createMany: async (a: any) => ((created = a.data), {}) },
    task: { findUnique: async () => ({ status: 'COMPLETED', deadline: new Date(Date.now() + 10 * DAY), assignments: [] }) },
  })
  assert.equal(await rescheduleReminders(done as any, ids.task), 0)
  assert.equal(created.length, 0)
})

test('UC-10: runner sends due reminders once, honours toggles and cancels finished tasks', async () => {
  const now = new Date('2026-12-10T08:00:00Z')
  const task = (status: string) => ({
    id: ids.task, title: 'Reels', status, deadline: new Date(now.getTime() + 2 * DAY),
    assignments: [{ userId: ids.freelancer }],
  })
  const rows = [
    { id: 'a', type: 'H_3', userId: ids.freelancer, taskId: ids.task, task: task('IN_PROGRESS') },
    { id: 'b', type: 'H_7', userId: ids.freelancer, taskId: ids.task, task: task('IN_PROGRESS') },
    { id: 'c', type: 'H_1', userId: ids.freelancer, taskId: ids.task, task: task('COMPLETED') },
  ]
  m.set(prisma.systemSetting, 'findUnique', async () => ({ ...DEFAULT_SETTINGS, reminderH7Enabled: false, escalationH1Enabled: false, noUpdateDetection: false, latePostingWarning: false }))
  const state = new Map(rows.map((r) => [r.id, 'PENDING']))
  m.set(prisma.scheduledNotification, 'findMany', async () => rows.filter((r) => state.get(r.id) === 'PENDING'))
  m.set(prisma.scheduledNotification, 'updateMany', async (a: any) => {
    if (state.get(a.where.id) !== 'PENDING') return { count: 0 }
    state.set(a.where.id, a.data.status)
    return { count: 1 }
  })
  const sent: any[] = []
  m.set(prisma.notification, 'create', async (a: any) => (sent.push(a.data), a.data))

  const first = await runDeadlineNotifications(now)
  assert.equal(first.sent, 1)
  assert.equal(first.skipped, 2)
  assert.equal(sent[0].type, 'H_3')
  assert.equal(state.get('b'), 'CANCELLED', 'H-7 toggle off')
  assert.equal(state.get('c'), 'CANCELLED', 'completed task')

  const second = await runDeadlineNotifications(now)
  assert.equal(second.sent, 0)
  assert.equal(sent.length, 1, 'idempotent')
})

test('UC-10: H-1 without a draft marks the task at risk and notifies Manager and Founder once', async () => {
  m.set(prisma.systemSetting, 'findUnique', async () => ({ ...DEFAULT_SETTINGS, noUpdateDetection: false, latePostingWarning: false }))
  m.set(prisma.scheduledNotification, 'findMany', async () => [])
  m.set(prisma.task, 'findMany', async () => [{ id: ids.task, title: 'Reels' }])
  let flagged = 0
  m.set(prisma.task, 'updateMany', async () => (flagged++ === 0 ? { count: 1 } : { count: 0 }))
  const escalations: any[] = []
  const notified: any[] = []
  mockTx({
    escalation: { findFirst: async () => null, create: async (a: any) => escalations.push(a.data) },
    user: { findMany: async (a: any) => (assert.deepEqual(a.where.role.in, ['FOUNDER', 'MANAGEMENT']), [{ id: ids.founder }, { id: ids.manager }]) },
    notification: { createMany: async (a: any) => notified.push(...a.data) },
  })
  const r1 = await runDeadlineNotifications()
  const r2 = await runDeadlineNotifications()
  assert.equal(r1.atRisk, 1)
  assert.equal(r2.atRisk, 0)
  assert.equal(escalations[0].type, 'AT_RISK')
  assert.deepEqual(notified.map((n) => n.userId).sort(), [ids.founder, ids.manager].sort())
  assert.ok(notified.every((n) => n.type === 'AT_RISK'))
})

test('cron endpoint requires CRON_SECRET', async () => {
  const original = process.env.CRON_SECRET
  process.env.CRON_SECRET = 'a-very-long-cron-secret-value'
  try {
    const res = await fetch(`${server.url}/api/cron/deadline-notifications`)
    assert.equal(res.status, 401)
    const wrong = await fetch(`${server.url}/api/cron/deadline-notifications`, { headers: { Authorization: 'Bearer nope' } })
    assert.equal(wrong.status, 401)
  } finally {
    if (original === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = original
  }
})

// ---------------------------------------------------------------- UC-05
test('UC-05: deadline before today is rejected and assignment schedules reminders + notifies', async () => {
  mockAuthUsers(m, prisma)
  m.set(prisma.project, 'findUnique', async () => ({ id: ids.project, status: 'ACTIVE' }))
  m.set(prisma.user, 'findMany', async () => [{ id: ids.freelancer }])
  const past = await call(server.url, 'POST', '/api/tasks', 'MANAGEMENT', {
    title: 'Reels', projectId: ids.project, freelancerIds: [ids.freelancer],
    deadline: new Date(Date.now() - 2 * DAY).toISOString(),
  })
  assert.equal(past.status, 400)
  assert.match(past.body.message, /hari ini/)

  const effects: string[] = []
  mockTx({
    task: {
      create: async (a: any) => ({ id: ids.task, ...a.data, assignments: [] }),
      findUnique: async () => ({ status: 'TODO', deadline: new Date(Date.now() + 10 * DAY), assignments: [{ userId: ids.freelancer }] }),
    },
    taskStatusHistory: { create: async (a: any) => effects.push(`history:${a.data.toStatus}`) },
    scheduledNotification: { createMany: async (a: any) => effects.push(`schedule:${a.data.length}`) },
    notification: { createMany: async (a: any) => effects.push(`notify:${a.data[0].type}`) },
  })
  const ok = await call(server.url, 'POST', '/api/tasks', 'MANAGEMENT', {
    title: 'Reels', projectId: ids.project, freelancerIds: [ids.freelancer], contentType: 'VIDEO',
    deadline: new Date(Date.now() + 10 * DAY).toISOString(),
  })
  assert.equal(ok.status, 201)
  assert.deepEqual(effects, ['history:TODO', 'schedule:3', 'notify:TASK_ASSIGNED'])
})

test('UC-05: inactive freelancers cannot be assigned', async () => {
  mockAuthUsers(m, prisma)
  m.set(prisma.project, 'findUnique', async () => ({ id: ids.project, status: 'ACTIVE' }))
  m.set(prisma.user, 'findMany', async () => [])
  const r = await call(server.url, 'POST', '/api/tasks', 'FOUNDER', { title: 'X', projectId: ids.project, freelancerIds: [ids.freelancer2] })
  assert.equal(r.status, 400)
})

// ---------------------------------------------------------------- UC-09
test('UC-09: freelancer status rules (draft first, no COMPLETED, taken-over refused)', async () => {
  mockAuthUsers(m, prisma)
  let assignment: any = { status: 'ACTIVE', task: { status: 'TODO' } }
  m.set(prisma.taskAssignment, 'findFirst', async () => assignment)
  mockTx({ task: { update: async (a: any) => ({ id: ids.task, ...a.data }) } })

  const review = await call(server.url, 'PATCH', `/api/freelancer-portal/tasks/${ids.task}/status`, 'FREELANCER', { status: 'REVIEW' })
  assert.equal(review.status, 409)
  assert.equal(review.body.code, 'DRAFT_REQUIRED')

  const done = await call(server.url, 'PATCH', `/api/freelancer-portal/tasks/${ids.task}/status`, 'FREELANCER', { status: 'COMPLETED' })
  assert.equal(done.status, 409)

  const start = await call(server.url, 'PATCH', `/api/freelancer-portal/tasks/${ids.task}/status`, 'FREELANCER', { status: 'IN_PROGRESS' })
  assert.equal(start.status, 200)

  assignment = { status: 'TAKEN_OVER', task: { status: 'IN_PROGRESS' } }
  const taken = await call(server.url, 'PATCH', `/api/freelancer-portal/tasks/${ids.task}/status`, 'FREELANCER', { status: 'TODO' })
  assert.equal(taken.status, 409)
  assert.match(taken.body.message, /dialihkan/)

  const manager = await call(server.url, 'PATCH', `/api/freelancer-portal/tasks/${ids.task}/status`, 'MANAGEMENT', { status: 'TODO' })
  assert.equal(manager.status, 403)
})

// ---------------------------------------------------------------- UC-11
test('UC-11: help request needs category + description, escalates, and can be withdrawn', async () => {
  mockAuthUsers(m, prisma)
  m.set(prisma.taskAssignment, 'findFirst', async () => ({ task: { title: 'Reels', status: 'IN_PROGRESS' } }))
  m.set(prisma.helpRequest, 'findFirst', async () => null)
  const effects: string[] = []
  mockTx({
    helpRequest: {
      create: async (a: any) => (effects.push(`help:${a.data.category}`), { id: ids.other, ...a.data }),
      updateMany: async () => (effects.push('cancel'), { count: 1 }),
    },
    escalation: {
      create: async (a: any) => effects.push(`escalation:${a.data.type}`),
      updateMany: async (a: any) => effects.push(`escalation:${a.data.status}`),
    },
    user: { findMany: async () => [{ id: ids.manager }] },
    notification: { createMany: async (a: any) => effects.push(`notify:${a.data[0].type}`) },
  })

  const missing = await call(server.url, 'POST', `/api/freelancer-portal/tasks/${ids.task}/help`, 'FREELANCER', { category: 'MATERIAL', message: ' ' })
  assert.equal(missing.status, 400)
  const badCat = await call(server.url, 'POST', `/api/freelancer-portal/tasks/${ids.task}/help`, 'FREELANCER', { category: 'X', message: 'butuh' })
  assert.equal(badCat.status, 400)

  const ok = await call(server.url, 'POST', `/api/freelancer-portal/tasks/${ids.task}/help`, 'FREELANCER', { category: 'MATERIAL', message: 'Footage belum ada' })
  assert.equal(ok.status, 201)
  const cancel = await call(server.url, 'DELETE', `/api/freelancer-portal/help/${ids.other}`, 'FREELANCER')
  assert.equal(cancel.status, 200)
  assert.deepEqual(effects, ['help:MATERIAL', 'escalation:HELP_REQUEST', 'notify:HELP_REQUEST', 'cancel', 'escalation:DISMISSED'])
})

// ---------------------------------------------------------------- UC-12
test('UC-12: takeover only to an active Manager/Founder, with reason, log and notification', async () => {
  mockAuthUsers(m, prisma)
  const effects: string[] = []
  let newOwner: any = { id: ids.freelancer2, role: 'FREELANCER', isActive: true, name: 'Budi' }
  let helpOpen = false
  mockTx({
    task: {
      findUnique: async (a: any) =>
        a.select?.assignments?.select?.id
          ? { id: ids.task, title: 'Reels', status: 'IN_PROGRESS', deadline: null, statusUpdatedAt: new Date(), atRiskAt: null, takenOverAt: null, revisionCount: 0, helpRequests: helpOpen ? [{ status: 'OPEN' }] : [], assignments: [{ id: 'x', userId: ids.freelancer }] }
          : { status: 'IN_PROGRESS', deadline: null, assignments: [] },
      update: async (a: any) => effects.push(a.data.takenOverAt ? 'takenOver' : 'update'),
    },
    user: { findUnique: async () => newOwner },
    taskAssignment: {
      updateMany: async (a: any) => effects.push(`assignment:${a.data.status}`),
      create: async () => effects.push('assignment:new'),
    },
    takeover: { create: async (a: any) => (effects.push(`log:${a.data.reason}`), a.data) },
    notification: { createMany: async (a: any) => effects.push(`notify:${a.data[0].type}:${a.data[0].userId}`) },
    activityLog: { create: async () => effects.push('activity') },
  })

  const noConfirm = await call(server.url, 'POST', `/api/tasks/${ids.task}/takeover`, 'MANAGEMENT', { newOwnerId: ids.manager, reason: 'Sakit' })
  assert.equal(noConfirm.status, 400)
  const toFreelancer = await call(server.url, 'POST', `/api/tasks/${ids.task}/takeover`, 'MANAGEMENT', { newOwnerId: ids.freelancer2, reason: 'Sakit', confirm: true })
  assert.equal(toFreelancer.status, 400)

  newOwner = { id: ids.manager, role: 'MANAGEMENT', isActive: true, name: 'Manajer' }
  // UC-12 pre-condition: only tasks at risk / needing help can be taken over.
  const notInTrouble = await call(server.url, 'POST', `/api/tasks/${ids.task}/takeover`, 'FOUNDER', { newOwnerId: ids.manager, reason: 'Sakit', confirm: true })
  assert.equal(notInTrouble.status, 409)
  assert.equal(notInTrouble.body.code, 'NOT_IN_TROUBLE')
  helpOpen = true
  const ok = await call(server.url, 'POST', `/api/tasks/${ids.task}/takeover`, 'FOUNDER', { newOwnerId: ids.manager, reason: 'Sakit', confirm: true })
  assert.equal(ok.status, 200)
  assert.ok(effects.includes('assignment:TAKEN_OVER'))
  assert.ok(effects.includes('log:Sakit'))
  assert.ok(effects.includes('takenOver'))
  assert.ok(effects.includes(`notify:TAKEOVER:${ids.freelancer}`))
  assert.ok(effects.includes('activity'))

  const asFreelancer = await call(server.url, 'POST', `/api/tasks/${ids.task}/takeover`, 'FREELANCER', { newOwnerId: ids.manager, reason: 'x', confirm: true })
  assert.equal(asFreelancer.status, 403)
})

// ---------------------------------------------------------------- UC-13
test('UC-13: only HTTPS Canva/CapCut/Drive links are accepted', () => {
  for (const ok of ['https://www.canva.com/design/abc', 'https://www.capcut.com/s/x', 'https://drive.google.com/file/d/1', 'https://docs.google.com/document/d/2']) {
    assert.equal(checkDraftLink(ok).ok, true, ok)
  }
  for (const bad of ['http://drive.google.com/x', 'https://evil-canva.com/x', 'https://example.com', 'nota url', '', 'https://user:pw@drive.google.com/x']) {
    assert.equal(checkDraftLink(bad).ok, false, bad)
  }
})

// ---------------------------------------------------------------- UC-15
test('UC-15: revision increments the counter and escalates to the Founder after 4', async () => {
  for (const [count, escalates] of [[4, false], [5, true]] as const) {
    const effects: string[] = []
    const tx = txWithDefaults({
      task: {
        findUnique: async () => ({ status: 'REVIEW', title: 'Reels' }),
        update: async (a: any) => (effects.push(`inc:${a.data.revisionCount.increment}`), { revisionCount: count, title: 'Reels' }),
      },
      revision: { create: async (a: any) => effects.push(`notes:${a.data.notes}`) },
      escalation: { findFirst: async () => null, create: async (a: any) => effects.push(`escalation:${a.data.type}`) },
      user: { findMany: async (a: any) => (effects.push(`roles:${a.where.role.in.join('+')}`), [{ id: ids.founder }]) },
      notification: { createMany: async (a: any) => effects.push(`notify:${a.data[0].type}`) },
    })
    const r = await requestRevision(tx as any, { taskId: ids.task, submissionId: ids.submission, submittedById: ids.freelancer, reviewerId: ids.manager, notes: 'Perbaiki intro' })
    assert.equal(r.revisionCount, count)
    assert.ok(effects.includes('inc:1'))
    assert.ok(effects.includes('notes:Perbaiki intro'))
    assert.ok(effects.includes('notify:REVISION_REQUESTED'))
    assert.equal(effects.includes('escalation:REVISION_EXCESS'), escalates)
    assert.equal(effects.includes('roles:FOUNDER'), escalates)
    assert.equal(effects.includes('notify:REVISION_ESCALATION'), escalates)
  }
})

// ---------------------------------------------------------------- UC-03
test('UC-03: archive refused while tasks are unfinished; duplicate names refused', async () => {
  mockAuthUsers(m, prisma)
  let open = 2
  mockTx({
    project: { findUnique: async () => ({ status: 'ACTIVE' }), update: async (a: any) => ({ id: ids.project, ...a.data }) },
    task: { count: async () => open },
  })
  const refused = await call(server.url, 'POST', `/api/projects/${ids.project}/archive`, 'MANAGEMENT')
  assert.equal(refused.status, 409)
  assert.equal(refused.body.code, 'HAS_OPEN_TASKS')
  open = 0
  const ok = await call(server.url, 'POST', `/api/projects/${ids.project}/archive`, 'MANAGEMENT')
  assert.equal(ok.status, 200)
  assert.equal(ok.body.data.status, 'ARCHIVED')

  m.set(prisma.project, 'findUnique', async () => ({ id: ids.project, clientId: ids.other, status: 'ACTIVE', startDate: null, endDate: null }))
  m.set(prisma.project, 'findFirst', async () => ({ id: 'other-project' }))
  const dup = await call(server.url, 'PUT', `/api/projects/${ids.project}`, 'MANAGEMENT', { name: 'Cabang D' })
  assert.equal(dup.status, 409)
  assert.equal((await call(server.url, 'POST', `/api/projects/${ids.project}/archive`, 'FREELANCER')).status, 403)
})

// ---------------------------------------------------------------- UC-06/07/08
test('UC-06/08: Kanban column mapping and deadline colour states', () => {
  assert.equal(kanbanColumn('REVISION'), 'IN_PROGRESS')
  assert.equal(kanbanColumn('REVIEW'), 'REVIEW')
  const now = new Date('2026-12-01T00:00:00Z')
  const s = { nearDeadlineDays: 3, criticalDeadlineDays: 1 }
  assert.equal(deadlineState(new Date(now.getTime() + 10 * DAY), s, now), 'SAFE')
  assert.equal(deadlineState(new Date(now.getTime() + 2 * DAY), s, now), 'NEAR')
  assert.equal(deadlineState(new Date(now.getTime() + 0.5 * DAY), s, now), 'CRITICAL')
  assert.equal(deadlineState(new Date(now.getTime() - DAY), s, now), 'OVERDUE')

  const flags = taskFlags(
    { status: 'IN_PROGRESS', deadline: new Date(now.getTime() + 0.5 * DAY), statusUpdatedAt: new Date(now.getTime() - 5 * DAY), atRiskAt: null, takenOverAt: now, revisionCount: 5, helpRequests: [{ status: 'OPEN' }] },
    DEFAULT_SETTINGS,
    now,
  )
  assert.equal(flags.isAtRisk, true)
  assert.equal(flags.noUpdate, true)
  assert.equal(flags.helpOpen, true)
  assert.equal(flags.takenOver, true)
  assert.equal(flags.revisionExcess, true)
})

test('UC-08: freelancers only see their own tasks in the calendar', async () => {
  mockAuthUsers(m, prisma)
  let where: any
  m.set(prisma.task, 'findMany', async (a: any) => ((where = a.where), []))
  const r = await call(server.url, 'GET', '/api/calendar?from=2026-12-01&to=2026-12-31', 'FREELANCER')
  assert.equal(r.status, 200)
  assert.deepEqual(where.assignments, { some: { userId: ids.freelancer, status: 'ACTIVE' } })
  await call(server.url, 'GET', '/api/calendar?from=2026-12-01&to=2026-12-31', 'MANAGEMENT')
  assert.equal(where.assignments, undefined)
  assert.equal((await call(server.url, 'GET', '/api/calendar?from=2026-01-01&to=2026-12-31', 'FOUNDER')).status, 400)
})

// ---------------------------------------------------------------- UC-16/17
test('UC-16/17: assets — duplicate warning, confirmed delete, scoped download with log', async () => {
  mockAuthUsers(m, prisma)
  m.set(prisma.asset, 'findFirst', async (a: any) => (a.where.AND ? null : { id: ids.other, name: 'Logo', fileUrl: 'https://drive.google.com/x' }))
  const dup = await call(server.url, 'POST', '/api/assets', 'FOUNDER', { name: 'Logo', fileUrl: 'https://drive.google.com/x', category: 'BRAND' })
  assert.equal(dup.status, 409)
  assert.equal(dup.body.code, 'DUPLICATE_ASSET')
  m.set(prisma.asset, 'create', async (a: any) => ({ id: ids.other, ...a.data }))
  const confirmed = await call(server.url, 'POST', '/api/assets', 'FOUNDER', { name: 'Logo', fileUrl: 'https://drive.google.com/x', category: 'BRAND', confirmDuplicate: true })
  assert.equal(confirmed.status, 201)

  assert.equal((await call(server.url, 'DELETE', `/api/assets/${ids.other}`, 'MANAGEMENT')).status, 400)

  let logged = 0
  m.set(prisma.assetDownloadLog, 'create', async () => logged++)
  const denied = await call(server.url, 'POST', `/api/assets/${ids.other}/download`, 'FREELANCER')
  assert.equal(denied.status, 404)
  assert.equal(logged, 0)
  m.set(prisma.asset, 'findFirst', async () => ({ id: ids.other, name: 'Logo', fileUrl: 'https://drive.google.com/x' }))
  const ok = await call(server.url, 'POST', `/api/assets/${ids.other}/download`, 'FREELANCER')
  assert.equal(ok.status, 200)
  assert.equal(ok.body.data.url, 'https://drive.google.com/x')
  assert.equal(logged, 1)
})

// ---------------------------------------------------------------- UC-18/19
test('UC-18: report summary counts on-time, late, post-late and average revisions', () => {
  const now = new Date('2026-12-20T00:00:00Z')
  const base: ReportTask = {
    id: '1', title: 'A', status: 'COMPLETED', contentType: 'VIDEO', deadline: new Date('2026-12-10'), scheduledPostAt: null,
    postedAt: null, revisionCount: 2, completedAt: new Date('2026-12-09'), projectName: 'P', branchName: 'D', assignee: 'Ana',
  }
  const r = summarize(
    [
      base,
      { ...base, id: '2', completedAt: new Date('2026-12-12'), revisionCount: 0, contentType: 'DESIGN' },
      { ...base, id: '3', status: 'IN_PROGRESS', completedAt: null, revisionCount: 1, scheduledPostAt: new Date('2026-12-15') },
    ],
    now,
  )
  assert.equal(r.summary.total, 3)
  assert.equal(r.summary.completed, 2)
  assert.equal(r.summary.onTime, 1)
  assert.equal(r.summary.late, 2)
  assert.equal(r.summary.postLate, 1)
  assert.equal(r.summary.avgRevisions, 1)
  assert.equal(r.byContentType.VIDEO.total, 2)
})

test('UC-19: honor = karya selesai × tarif freelancer + penyesuaian; missing rate blocks totals', () => {
  const works = [
    { freelancerId: 'f1', onTime: true, revisionCount: 1 },
    { freelancerId: 'f1', onTime: false, revisionCount: 2 },
    { freelancerId: 'f1', onTime: true, revisionCount: 0 },
    { freelancerId: 'f2', onTime: true, revisionCount: 0 },
  ]
  const people = [
    { id: 'f1', name: 'Dimas P', specialization: 'EDITOR', rate: 150000 },
    { id: 'f2', name: 'Bagas T', specialization: 'EDITOR', rate: 150000 },
  ]
  const r = computePayroll(works, people, { f1: { amount: 100000, note: 'Bonus' }, f2: { amount: -50000, note: 'Telat' } })
  const dimas = r.lines.find((l) => l.freelancerId === 'f1')!
  assert.equal(dimas.completedCount, 3)
  assert.equal(dimas.baseAmount, 450000)
  assert.equal(dimas.total, 550000)
  assert.equal(dimas.onTimeRate, 67)
  assert.equal(dimas.avgRevisions, 1)
  assert.equal(r.totals.total, 650000)
  assert.equal(r.totals.adjustment, 50000)
  assert.equal(r.totals.onTimeRate, 75)
  assert.deepEqual(r.missingRates, [])

  const missing = computePayroll(works, [people[0], { ...people[1], rate: null }])
  assert.deepEqual(missing.missingRates, ['Bagas T'])
  assert.equal(missing.totals.total, null)
  assert.equal(missing.lines.find((l) => l.freelancerId === 'f2')!.baseAmount, null)
})

test('UC-19: monthRange parses YYYY-MM', () => {
  const r = monthRange('2026-11')!
  assert.equal(r.start.getDate(), 1)
  assert.equal(r.end.getDate(), 30)
  assert.equal(monthRange('2026-13'), null)
})

test('UC-19: only the Manager saves; saved month is final; rates and notes are required', async () => {
  mockAuthUsers(m, prisma)
  let saved: any = null
  m.set(prisma.payrollRecap, 'findUnique', async () => saved)
  m.set(prisma.submission, 'findMany', async () => [
    { reviewedAt: new Date('2026-11-05'), submittedById: ids.freelancer, task: { id: ids.task, title: 'Reels', deadline: new Date('2026-11-10'), revisionCount: 1, contentType: 'VIDEO', project: { name: 'P', branch: null } } },
  ])
  let rate: string | null = null
  m.set(prisma.user, 'findMany', async () => [{ id: ids.freelancer, name: 'Dimas P', specialization: 'EDITOR', ratePerWork: rate }])
  let created: any
  m.set(prisma.payrollRecap, 'create', async (a: any) => ((created = a.data), { id: ids.other, createdAt: new Date() }))

  assert.equal((await call(server.url, 'POST', '/api/payroll', 'FOUNDER', { period: '2026-11' })).status, 403)

  const noRate = await call(server.url, 'POST', '/api/payroll', 'MANAGEMENT', { period: '2026-11' })
  assert.equal(noRate.status, 400)
  assert.equal(noRate.body.code, 'MISSING_RATES')

  rate = '150000'
  const preview = await call(server.url, 'GET', '/api/payroll?period=2026-11', 'FOUNDER')
  assert.equal(preview.status, 200)
  assert.equal(preview.body.data.saved, null)
  assert.equal(preview.body.data.totals.total, 150000)

  const noNote = await call(server.url, 'POST', '/api/payroll', 'MANAGEMENT', { period: '2026-11', adjustments: [{ freelancerId: ids.freelancer, amount: 100000 }] })
  assert.equal(noNote.status, 400)

  const ok = await call(server.url, 'POST', '/api/payroll', 'MANAGEMENT', { period: '2026-11', adjustments: [{ freelancerId: ids.freelancer, amount: 100000, note: 'Bonus kejar tayang' }] })
  assert.equal(ok.status, 201)
  assert.equal(created.period, '2026-11')
  assert.equal(created.total, 250000)
  assert.equal(created.createdById, ids.manager)
  assert.equal(created.items.create[0].adjustmentNote, 'Bonus kejar tayang')

  saved = { id: ids.other }
  assert.equal((await call(server.url, 'POST', '/api/payroll', 'MANAGEMENT', { period: '2026-11' })).status, 409)
  assert.equal((await call(server.url, 'GET', '/api/payroll?period=2026-11', 'FREELANCER')).status, 403)
  assert.equal((await call(server.url, 'GET', '/api/payroll?period=bulan', 'MANAGEMENT')).status, 400)
})

// ---------------------------------------------------------------- Eskalasi / Notifikasi
test('FH-12: escalations are handled or dismissed once; freelancers have no access', async () => {
  mockAuthUsers(m, prisma)
  let open = true
  const effects: string[] = []
  mockTx({
    escalation: {
      updateMany: async (a: any) => (open ? ((open = false), effects.push(a.data.status), { count: 1 }) : { count: 0 }),
      findUnique: async () => ({ id: ids.other, helpRequestId: ids.submission }),
    },
    helpRequest: { updateMany: async (a: any) => effects.push(`help:${a.data.status}`) },
  })
  assert.equal((await call(server.url, 'PATCH', `/api/escalations/${ids.other}`, 'FOUNDER', { action: 'HANDLE', note: 'Footage dikirim' })).status, 200)
  assert.deepEqual(effects, ['HANDLED', 'help:RESOLVED'])
  assert.equal((await call(server.url, 'PATCH', `/api/escalations/${ids.other}`, 'FOUNDER', { action: 'DISMISS' })).status, 409)
  assert.equal((await call(server.url, 'GET', '/api/escalations', 'FREELANCER')).status, 403)
})

test('notifications are scoped to the current user and can be marked read', async () => {
  mockAuthUsers(m, prisma)
  let where: any
  m.set(prisma.notification, 'findMany', async (a: any) => ((where = a.where), []))
  m.set(prisma.notification, 'count', async () => 3)
  const r = await call(server.url, 'GET', '/api/notifications?tab=escalation', 'FREELANCER')
  assert.equal(r.status, 200)
  assert.equal(r.body.unread, 3)
  assert.equal(where.userId, roleUser.FREELANCER.id)
  assert.ok(where.type.in.includes('AT_RISK'))
  m.set(prisma.notification, 'updateMany', async (a: any) => (assert.equal(a.where.userId, roleUser.MANAGEMENT.id), { count: 0 }))
  assert.equal((await call(server.url, 'PATCH', `/api/notifications/${ids.other}/read`, 'MANAGEMENT')).status, 404)
})
