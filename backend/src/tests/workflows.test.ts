import assert from 'node:assert/strict'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import type { AddressInfo } from 'node:net'
import express from 'express'
import jwt from 'jsonwebtoken'
import reviewRoutes from '../routes/review.routes'
import freelancerPortalRoutes from '../routes/freelancer-portal.routes'
import prisma from '../config/prisma'
import { txWithDefaults } from './helpers'

const userId = '95e72d46-17de-4e8d-a54b-4b4851d0d003'
const submissionId = 'd90e63d7-1d3d-4c5c-954b-f5bc6b5fb1d1'
const taskId = 'bd6fa2d0-8389-49e1-9ae3-29c2cc7d52fe'
const secret = 'workflow-test-secret-that-is-long-enough-to-sign-tokens'
const user = { id: userId, role: 'FOUNDER', isActive: true, tokenVersion: 0 }

const app = express()
app.use(express.json())
app.use('/api/reviews', reviewRoutes)
app.use('/api/freelancer-portal', freelancerPortalRoutes)

let server: ReturnType<typeof app.listen>
let baseUrl: string
let originalSecret: string | undefined
let restorers: Array<() => void> = []

function replaceMethod(target: object, key: string, value: unknown): void {
  const original = Object.getOwnPropertyDescriptor(target, key)
  Object.defineProperty(target, key, {
    configurable: true,
    writable: true,
    value,
  })
  restorers.push(() => {
    if (original) {
      Object.defineProperty(target, key, original)
    } else {
      Reflect.deleteProperty(target, key)
    }
  })
}

function issueToken(role = user.role) {
  return jwt.sign(
    { sub: user.id, role, tokenVersion: user.tokenVersion },
    secret,
    { expiresIn: '1h' },
  )
}

before(async () => {
  originalSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = secret

  replaceMethod(prisma.user, 'findUnique', async () => user)
  replaceMethod(prisma.submission, 'findUnique', async () => ({
    id: submissionId,
    status: 'PENDING',
    taskId,
  }))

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
  for (const restore of restorers.reverse()) restore()
  if (originalSecret === undefined) {
    delete process.env.JWT_SECRET
  } else {
    process.env.JWT_SECRET = originalSecret
  }
  await prisma.$disconnect()
})

test('submission and review workflow protections', async (t) => {
  await t.test('rejects repeated approval and rejection when the pending-state compare-and-set loses', async () => {
    let taskUpdates = 0
    let revisionsCreated = 0
    const transaction = {
      submission: {
        updateMany: async () => ({ count: 0 }),
        findUnique: async () => null,
      },
      task: {
        update: async () => {
          taskUpdates += 1
        },
      },
      revision: {
        create: async () => {
          revisionsCreated += 1
        },
      },
    }

    replaceMethod(
      prisma,
      '$transaction',
      async (callback: (tx: never) => Promise<unknown>) =>
        callback(txWithDefaults(transaction) as never),
    )

    const token = issueToken()
    const approveResponse = await fetch(
      `${baseUrl}/api/reviews/${submissionId}/approve`,
      {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      },
    )
    assert.equal(approveResponse.status, 409)

    const rejectResponse = await fetch(
      `${baseUrl}/api/reviews/${submissionId}/reject`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ notes: 'Please revise this work.' }),
      },
    )
    assert.equal(rejectResponse.status, 409)
    assert.equal(taskUpdates, 0)
    assert.equal(revisionsCreated, 0)
  })

  await t.test('freelancer task queries are scoped to active assignments and own submissions', async () => {
    let capturedQuery: {
      where: {
        assignments: { some: { userId: string; status: string } }
      }
      include: {
        submissions: { where: { submittedById: string } }
      }
    } | undefined

    user.role = 'FREELANCER'
    replaceMethod(prisma.user, 'findUnique', async () => user)
    replaceMethod(prisma.task, 'findMany', async (query: typeof capturedQuery) => {
      capturedQuery = query
      return []
    })

    const response = await fetch(`${baseUrl}/api/freelancer-portal/tasks`, {
      headers: { Authorization: `Bearer ${issueToken()}` },
    })

    assert.equal(response.status, 200)
    assert.equal(capturedQuery?.where.assignments.some.userId, userId)
    assert.equal(capturedQuery?.where.assignments.some.status, 'ACTIVE')
    assert.equal(capturedQuery?.include.submissions.where.submittedById, userId)
  })

  await t.test('rejects invalid submission URLs before accessing assignment data', async () => {
    user.role = 'FREELANCER'
    replaceMethod(prisma.user, 'findUnique', async () => user)

    const response = await fetch(
      `${baseUrl}/api/freelancer-portal/tasks/${taskId}/submissions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${issueToken('FREELANCER')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fileUrl: 'http://example.com/work' }),
      },
    )

    assert.equal(response.status, 400)
  })

  await t.test('blocks a second pending submission before opening a transaction', async () => {
    let transactionCalls = 0
    user.role = 'FREELANCER'
    replaceMethod(prisma.user, 'findUnique', async () => user)
    replaceMethod(prisma.taskAssignment, 'findFirst', async () => ({
      task: { status: 'IN_PROGRESS' },
    }))
    replaceMethod(prisma.submission, 'findFirst', async () => ({
      status: 'PENDING',
    }))
    replaceMethod(prisma, '$transaction', async () => {
      transactionCalls += 1
      throw new Error('Transaction should not be reached')
    })

    const response = await fetch(
      `${baseUrl}/api/freelancer-portal/tasks/${taskId}/submissions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${issueToken('FREELANCER')}`,
          'Content-Type': 'application/json',
        },
        // UC-13 only accepts Canva/CapCut/Drive links; use one so this test still
        // exercises the duplicate-pending check rather than the host check.
        body: JSON.stringify({ fileUrl: 'https://drive.google.com/file/d/work' }),
      },
    )

    assert.equal(response.status, 400)
    assert.equal(transactionCalls, 0)
  })

  await t.test('approves a pending submission and completes its task', async () => {
    let taskStatus = ''
    user.role = 'FOUNDER'
    replaceMethod(prisma.user, 'findUnique', async () => user)
    replaceMethod(prisma.submission, 'findUnique', async () => ({
      id: submissionId,
      status: 'PENDING',
      taskId,
    }))

    const transaction = {
      submission: {
        updateMany: async () => ({ count: 1 }),
        findUnique: async () => ({
          id: submissionId,
          status: 'APPROVED',
          taskId,
        }),
      },
      task: {
        update: async (args: { data: { status: string } }) => {
          taskStatus = args.data.status
        },
      },
    }

    replaceMethod(
      prisma,
      '$transaction',
      async (callback: (tx: never) => Promise<unknown>) =>
        callback(txWithDefaults(transaction) as never),
    )

    const response = await fetch(
      `${baseUrl}/api/reviews/${submissionId}/approve`,
      {
        method: 'PUT',
        headers: { Authorization: `Bearer ${issueToken()}` },
      },
    )
    const body = await response.json() as {
      data: { status: string }
    }

    assert.equal(response.status, 200)
    assert.equal(body.data.status, 'APPROVED')
    assert.equal(taskStatus, 'COMPLETED')
  })

  await t.test('rejects a pending submission, records notes, and requests revision', async () => {
    let taskStatus = ''
    let revisionNotes = ''
    user.role = 'FOUNDER'
    replaceMethod(prisma.user, 'findUnique', async () => user)
    replaceMethod(prisma.submission, 'findUnique', async () => ({
      id: submissionId,
      status: 'PENDING',
      taskId,
    }))

    const transaction = {
      submission: {
        updateMany: async () => ({ count: 1 }),
        findUnique: async () => ({
          id: submissionId,
          status: 'REJECTED',
          taskId,
        }),
      },
      revision: {
        create: async (args: { data: { notes: string } }) => {
          revisionNotes = args.data.notes
        },
      },
      task: {
        update: async (args: { data: { status: string } }) => {
          taskStatus = args.data.status
        },
      },
    }

    replaceMethod(
      prisma,
      '$transaction',
      async (callback: (tx: never) => Promise<unknown>) =>
        callback(txWithDefaults(transaction) as never),
    )

    const response = await fetch(
      `${baseUrl}/api/reviews/${submissionId}/reject`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${issueToken()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ notes: 'Please revise this work.' }),
      },
    )
    const body = await response.json() as {
      data: { status: string }
    }

    assert.equal(response.status, 200)
    assert.equal(body.data.status, 'REJECTED')
    assert.equal(revisionNotes, 'Please revise this work.')
    assert.equal(taskStatus, 'REVISION')
  })

  await t.test('clamps review pagination parameters before querying', async () => {
    let capturedQuery: { skip: number; take: number } | undefined
    user.role = 'FOUNDER'
    replaceMethod(prisma.user, 'findUnique', async () => user)
    replaceMethod(
      prisma.submission,
      'findMany',
      async (query: { skip: number; take: number }) => {
        capturedQuery = query
        return []
      },
    )
    replaceMethod(prisma.submission, 'count', async () => 0)
    replaceMethod(prisma.submission, 'groupBy', async () => [])

    const response = await fetch(`${baseUrl}/api/reviews?page=3&limit=1000`, {
      headers: { Authorization: `Bearer ${issueToken()}` },
    })
    const body = await response.json() as {
      pagination: { page: number; limit: number }
    }

    assert.equal(response.status, 200)
    assert.equal(body.pagination.page, 3)
    assert.equal(body.pagination.limit, 100)
    assert.equal(capturedQuery?.skip, 200)
    assert.equal(capturedQuery?.take, 100)
  })
})
