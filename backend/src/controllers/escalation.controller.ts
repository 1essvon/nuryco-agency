import type { EscalationStatus, EscalationType, Prisma } from '@prisma/client'
import { z } from 'zod'
import prisma from '../config/prisma'
import { currentUser, handler, HttpError, parseBody, uuidParam } from '../lib/http'

const TYPES: EscalationType[] = ['HELP_REQUEST', 'AT_RISK', 'NO_UPDATE', 'REVISION_EXCESS']
const STATUSES: EscalationStatus[] = ['OPEN', 'HANDLED', 'DISMISSED']

/** GET /api/escalations?type=&status=OPEN — FH-12 Eskalasi. */
export const listEscalations = handler('mengambil eskalasi', async (req, res) => {
  const type = String(req.query.type ?? '').toUpperCase()
  const status = String(req.query.status ?? 'OPEN').toUpperCase()
  if (type && !TYPES.includes(type as EscalationType)) throw new HttpError(400, 'Jenis eskalasi tidak valid')
  if (!STATUSES.includes(status as EscalationStatus)) throw new HttpError(400, 'Status eskalasi tidak valid')

  const where: Prisma.EscalationWhereInput = {
    status: status as EscalationStatus,
    ...(type && { type: type as EscalationType }),
  }
  const [data, groups] = await Promise.all([
    prisma.escalation.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        task: {
          select: {
            id: true,
            title: true,
            status: true,
            deadline: true,
            revisionCount: true,
            project: { select: { id: true, name: true, branch: { select: { name: true } } } },
            assignments: {
              where: { status: 'ACTIVE' },
              orderBy: { assignedAt: 'asc' },
              select: { user: { select: { id: true, name: true } } },
            },
          },
        },
        helpRequest: { select: { id: true, category: true, message: true, requestedBy: { select: { id: true, name: true } } } },
        resolvedBy: { select: { id: true, name: true } },
      },
    }),
    prisma.escalation.groupBy({ by: ['type'], where: { status: 'OPEN' }, _count: { _all: true } }),
  ])
  const counts = Object.fromEntries(TYPES.map((t) => [t, groups.find((g) => g.type === t)?._count._all ?? 0]))
  res.json({ success: true, data, counts })
})

const resolveSchema = z.object({
  action: z.enum(['HANDLE', 'DISMISS'], { message: 'Aksi harus Tangani atau Abaikan' }),
  note: z.string().trim().max(1000).optional(),
})

/** PATCH /api/escalations/:id — Tangani / Abaikan. */
export const resolveEscalation = handler('memproses eskalasi', async (req, res) => {
  const me = currentUser(req)
  const id = uuidParam(req, 'id', 'ID eskalasi')
  const input = parseBody(resolveSchema, req.body)
  const now = new Date()

  const escalation = await prisma.$transaction(async (tx) => {
    const updated = await tx.escalation.updateMany({
      where: { id, status: 'OPEN' },
      data: {
        status: input.action === 'HANDLE' ? 'HANDLED' : 'DISMISSED',
        note: input.note ?? null,
        resolvedById: me.id,
        resolvedAt: now,
      },
    })
    if (updated.count === 0) return null
    const row = await tx.escalation.findUnique({ where: { id } })
    // Handling a help escalation also answers the help request (UC-11).
    if (row?.helpRequestId && input.action === 'HANDLE') {
      await tx.helpRequest.updateMany({
        where: { id: row.helpRequestId, status: 'OPEN' },
        data: { status: 'RESOLVED', resolvedById: me.id, resolvedAt: now, response: input.note ?? null },
      })
    }
    return row
  })
  if (!escalation) throw new HttpError(409, 'Eskalasi tidak ditemukan atau sudah diproses')
  res.json({ success: true, message: input.action === 'HANDLE' ? 'Eskalasi ditangani' : 'Eskalasi diabaikan', data: escalation })
})
