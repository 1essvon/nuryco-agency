import type { Prisma } from '@prisma/client'
import { changeTaskStatus } from './task-events'
import { cancelReminders } from './deadline-scheduler'
import { notifyRoles, notifyUsers } from './notify'
import { REVISION_ESCALATION_LIMIT } from './task-flags'

type Tx = Prisma.TransactionClient

/** UC-14 approve: task -> COMPLETED, record reviewer, stop reminders, notify. */
export async function completeApprovedTask(
  tx: Tx,
  p: { taskId: string; submissionId: string; submittedById: string; reviewerId: string },
) {
  const now = new Date()
  await tx.submission.updateMany({
    where: { id: p.submissionId },
    data: { reviewedById: p.reviewerId, reviewedAt: now },
  })
  const task = await tx.task.findUnique({ where: { id: p.taskId }, select: { status: true, title: true } })
  await changeTaskStatus(tx, {
    taskId: p.taskId,
    from: task?.status ?? null,
    to: 'COMPLETED',
    byId: p.reviewerId,
    note: 'Draf disetujui',
  })
  await cancelReminders(tx, p.taskId)
  await tx.escalation.updateMany({
    where: { taskId: p.taskId, status: 'OPEN', type: { in: ['AT_RISK', 'NO_UPDATE'] } },
    data: { status: 'HANDLED', resolvedAt: now, resolvedById: p.reviewerId, note: 'Tugas selesai' },
  })
  await notifyUsers(tx, [p.submittedById], {
    type: 'TASK_DONE',
    title: 'Draf disetujui',
    message: `Draf untuk "${task?.title ?? 'tugas'}" disetujui. Tugas selesai.`,
    taskId: p.taskId,
  })
}

/**
 * UC-15 request revision: revision count + 1, task back to REVISION.
 * More than 4 revisions flags the card and notifies the Founder
 * (REVISION_EXCESS escalation, keputusan konflik 3).
 */
export async function requestRevision(
  tx: Tx,
  p: { taskId: string; submissionId: string; submittedById: string; reviewerId: string; notes: string },
) {
  const now = new Date()
  await tx.submission.updateMany({
    where: { id: p.submissionId },
    data: { reviewedById: p.reviewerId, reviewedAt: now },
  })
  await tx.revision.create({
    data: { submissionId: p.submissionId, reviewerId: p.reviewerId, notes: p.notes },
  })
  const before = await tx.task.findUnique({
    where: { id: p.taskId },
    select: { status: true, title: true },
  })
  const task = await changeTaskStatus(tx, {
    taskId: p.taskId,
    from: before?.status ?? null,
    to: 'REVISION',
    byId: p.reviewerId,
    note: 'Revisi diminta',
    extraData: { revisionCount: { increment: 1 } },
  })
  const title = before?.title ?? task?.title ?? 'tugas'
  const revisionCount = task?.revisionCount ?? 0

  await notifyUsers(tx, [p.submittedById], {
    type: 'REVISION_REQUESTED',
    title: 'Revisi diminta',
    message: `Revisi ke-${revisionCount} untuk "${title}": ${p.notes}`,
    taskId: p.taskId,
  })

  if (revisionCount > REVISION_ESCALATION_LIMIT) {
    const open = await tx.escalation.findFirst({
      where: { taskId: p.taskId, type: 'REVISION_EXCESS', status: 'OPEN' },
      select: { id: true },
    })
    if (!open) {
      await tx.escalation.create({ data: { taskId: p.taskId, type: 'REVISION_EXCESS' } })
    }
    await notifyRoles(tx, ['FOUNDER'], {
      type: 'REVISION_ESCALATION',
      title: 'Revisi berlebih',
      message: `"${title}" sudah direvisi ${revisionCount} kali (batas ${REVISION_ESCALATION_LIMIT}).`,
      taskId: p.taskId,
    })
  }
  return { revisionCount }
}
