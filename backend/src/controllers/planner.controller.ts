import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import prisma from '../config/prisma'
import { currentUser, handler, HttpError, parseBody, startOfToday, UUID_RE, uuidParam } from '../lib/http'
import { rescheduleReminders } from '../domain/deadline-scheduler'
import { notifyUsers } from '../domain/notify'

/**
 * Content Planner (Figma FH-10c..g / MH-10c..g): a brief is a spreadsheet whose
 * rows are production tasks (UML Brief 1..* Tugas, keputusan konflik 7).
 * Fixed columns map to task fields; custom columns live on the brief and their
 * values on each task.
 */

const COLUMN_TYPES = ['TEXT', 'DATE', 'SELECT', 'URL', 'NUMBER'] as const

const columnSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,40}$/i, 'ID kolom tidak valid'),
  name: z.string().trim().min(1, 'Nama kolom wajib diisi').max(60, 'Nama kolom maksimal 60 karakter'),
  type: z.enum(COLUMN_TYPES, { message: 'Tipe data kolom tidak valid' }),
  options: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
})

const rowSchema = z.object({
  taskId: z.string().regex(UUID_RE).optional(),
  deadline: z.string().max(40).nullish(),
  platform: z.string().trim().max(60).nullish(),
  format: z.string().trim().max(60).nullish(),
  title: z.string().trim().min(1, 'Judul / Tema wajib diisi pada setiap baris').max(200),
  description: z.string().max(5000).nullish(),
  freelancerId: z.string().regex(UUID_RE).nullish(),
  values: z.record(z.string(), z.string().max(500)).optional(),
})

const saveSchema = z.object({
  content: z.string().max(20000).optional(),
  columns: z.array(columnSchema).max(20, 'Maksimal 20 kolom tambahan').default([]),
  rows: z.array(rowSchema).max(300, 'Maksimal 300 baris').default([]),
})

type Column = z.infer<typeof columnSchema>

function readColumns(json: Prisma.JsonValue | null): Column[] {
  const parsed = z.array(columnSchema).safeParse(json ?? [])
  return parsed.success ? parsed.data : []
}

function parseDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) throw new HttpError(400, 'Tanggal pada content planner tidak valid')
  return d
}

/** GET /api/briefs/:id/planner */
export const getPlanner = handler('mengambil content planner', async (req, res) => {
  const id = uuidParam(req, 'id', 'ID brief')
  const brief = await prisma.brief.findUnique({
    where: { id },
    include: {
      project: { select: { id: true, name: true, status: true, branch: { select: { id: true, name: true } } } },
      tasks: {
        orderBy: [{ deadline: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          title: true,
          description: true,
          deadline: true,
          platform: true,
          format: true,
          status: true,
          plannerValues: true,
          takenOverAt: true,
          assignments: {
            where: { status: 'ACTIVE' },
            orderBy: { assignedAt: 'asc' },
            select: { user: { select: { id: true, name: true, role: true } } },
          },
        },
      },
    },
  })
  if (!brief) throw new HttpError(404, 'Brief tidak ditemukan')
  const freelancers = await prisma.user.findMany({
    where: { role: 'FREELANCER', isActive: true },
    select: { id: true, name: true, specialization: true },
    orderBy: { name: 'asc' },
  })
  res.json({
    success: true,
    data: {
      brief: { id: brief.id, title: brief.title, content: brief.content, project: brief.project, updatedAt: brief.updatedAt },
      columns: readColumns(brief.plannerColumns),
      rows: brief.tasks.map((t) => ({
        taskId: t.id,
        deadline: t.deadline,
        platform: t.platform,
        format: t.format,
        title: t.title,
        description: t.description,
        freelancer: t.assignments[0]?.user ?? null,
        status: t.status,
        takenOver: t.takenOverAt !== null,
        values: (t.plannerValues as Record<string, string> | null) ?? {},
      })),
      freelancers,
    },
  })
})

/** PUT /api/briefs/:id/planner — "Simpan" saves columns and rows (creates/updates tasks). */
export const savePlanner = handler('menyimpan content planner', async (req, res) => {
  const me = currentUser(req)
  const id = uuidParam(req, 'id', 'ID brief')
  const input = parseBody(saveSchema, req.body)

  const brief = await prisma.brief.findUnique({
    where: { id },
    select: { id: true, projectId: true, project: { select: { status: true } } },
  })
  if (!brief) throw new HttpError(404, 'Brief tidak ditemukan')
  if (brief.project.status === 'ARCHIVED') throw new HttpError(409, 'Proyek brief ini sudah diarsipkan')

  const columnIds = new Set(input.columns.map((c) => c.id))
  if (columnIds.size !== input.columns.length) throw new HttpError(400, 'ID kolom duplikat')

  const freelancerIds = [...new Set(input.rows.map((r) => r.freelancerId).filter((v): v is string => !!v))]
  if (freelancerIds.length) {
    const ok = await prisma.user.count({ where: { id: { in: freelancerIds }, role: 'FREELANCER', isActive: true } })
    if (ok !== freelancerIds.length) throw new HttpError(400, 'Freelancer tidak valid atau sudah nonaktif')
  }

  const existingIds = input.rows.map((r) => r.taskId).filter((v): v is string => !!v)
  const existing = await prisma.task.findMany({
    where: { id: { in: existingIds }, briefId: id },
    select: {
      id: true,
      status: true,
      deadline: true,
      takenOverAt: true,
      assignments: { where: { status: 'ACTIVE' }, select: { userId: true, user: { select: { role: true } } } },
    },
  })
  const byId = new Map(existing.map((t) => [t.id, t]))
  if (byId.size !== new Set(existingIds).size) throw new HttpError(400, 'Baris planner tidak cocok dengan tugas pada brief ini')

  const today = startOfToday()
  const values = (row: z.infer<typeof rowSchema>) =>
    Object.fromEntries(Object.entries(row.values ?? {}).filter(([k, v]) => columnIds.has(k) && v !== ''))

  const result = await prisma.$transaction(async (tx) => {
    await tx.brief.update({
      where: { id },
      data: {
        plannerColumns: input.columns as unknown as Prisma.InputJsonValue,
        ...(input.content !== undefined && { content: input.content }),
      },
    })
    let created = 0
    let updated = 0
    for (const [index, row] of input.rows.entries()) {
      const deadline = parseDate(row.deadline)
      const base = {
        title: row.title,
        description: row.description?.trim() || null,
        platform: row.platform || null,
        format: row.format || null,
        plannerValues: values(row) as Prisma.InputJsonValue,
      }

      if (!row.taskId) {
        // UC-05 rules for new rows.
        if (deadline && deadline < today) throw new HttpError(400, `Baris ${index + 1}: tenggat tidak boleh sebelum hari ini`)
        const task = await tx.task.create({
          data: {
            ...base,
            deadline: deadline ?? null,
            projectId: brief.projectId,
            briefId: id,
            createdById: me.id,
            ...(row.freelancerId && { assignments: { create: [{ userId: row.freelancerId, status: 'ACTIVE' as const }] } }),
          },
        })
        await tx.taskStatusHistory.create({
          data: { taskId: task.id, fromStatus: null, toStatus: 'TODO', changedById: me.id, note: 'Tugas dibuat dari content planner' },
        })
        await rescheduleReminders(tx, task.id)
        if (row.freelancerId) {
          await notifyUsers(tx, [row.freelancerId], { type: 'TASK_ASSIGNED', title: 'Tugas baru', message: `Anda ditugaskan: "${row.title}"`, taskId: task.id })
        }
        created++
        continue
      }

      const current = byId.get(row.taskId)!
      const locked = current.status === 'COMPLETED'
      const deadlineChanged =
        !locked && deadline !== undefined && (deadline?.getTime() ?? null) !== (current.deadline?.getTime() ?? null)
      if (deadlineChanged && deadline && deadline < today) {
        throw new HttpError(400, `Baris ${index + 1}: tenggat tidak boleh sebelum hari ini`)
      }
      await tx.task.update({ where: { id: row.taskId }, data: { ...base, ...(deadlineChanged && { deadline }) } })

      // Freelancer column: only for open tasks that were not taken over.
      const currentFreelancers = current.assignments.filter((a) => a.user.role === 'FREELANCER').map((a) => a.userId)
      const wanted = row.freelancerId ?? null
      const changeAssignee =
        !locked && !current.takenOverAt && row.freelancerId !== undefined &&
        !(currentFreelancers.length === (wanted ? 1 : 0) && (!wanted || currentFreelancers[0] === wanted))
      if (changeAssignee) {
        const removed = currentFreelancers.filter((u) => u !== wanted)
        if (removed.length) {
          await tx.taskAssignment.updateMany({
            where: { taskId: row.taskId, userId: { in: removed }, status: 'ACTIVE' },
            data: { status: 'REMOVED', removedAt: new Date() },
          })
        }
        if (wanted && !currentFreelancers.includes(wanted)) {
          await tx.taskAssignment.create({ data: { taskId: row.taskId, userId: wanted, status: 'ACTIVE' } })
          await notifyUsers(tx, [wanted], { type: 'TASK_ASSIGNED', title: 'Tugas baru', message: `Anda ditugaskan: "${row.title}"`, taskId: row.taskId })
        }
      }
      if (deadlineChanged || changeAssignee) await rescheduleReminders(tx, row.taskId)
      updated++
    }
    return { created, updated }
  })

  res.json({ success: true, message: 'Content planner disimpan', data: result })
})
