import prisma from '../config/prisma'
import { HttpError } from '../lib/http'
import { cancelReminders, rescheduleReminders } from './deadline-scheduler'
import { notifyUsers } from './notify'

/**
 * UC-12 Takeover: hand a task from its freelancer(s) to a Manager or the
 * Founder. Logs who/when/why (Takeover row + ActivityLog), notifies the
 * previous freelancer(s) and moves the reminder schedule to the new owner.
 */
export async function performTakeover(params: {
  taskId: string
  actorId: string
  newOwnerId: string
  reason: string
}) {
  const reason = params.reason.trim()
  if (!reason) throw new HttpError(400, 'Alasan pengalihan wajib diisi')

  return prisma.$transaction(async (tx) => {
    const [task, newOwner] = await Promise.all([
      tx.task.findUnique({
        where: { id: params.taskId },
        select: {
          id: true,
          title: true,
          status: true,
          assignments: { where: { status: 'ACTIVE' }, select: { id: true, userId: true } },
        },
      }),
      tx.user.findUnique({
        where: { id: params.newOwnerId },
        select: { id: true, role: true, isActive: true, name: true },
      }),
    ])

    if (!task) throw new HttpError(404, 'Tugas tidak ditemukan')
    if (task.status === 'COMPLETED') throw new HttpError(409, 'Tugas yang sudah selesai tidak dapat dialihkan')
    if (!newOwner || !newOwner.isActive || newOwner.role === 'FREELANCER') {
      throw new HttpError(400, 'Penanggung jawab baru harus Manajer atau Founder yang aktif')
    }

    const fromUserIds = task.assignments.map((a) => a.userId).filter((id) => id !== newOwner.id)
    const now = new Date()

    await tx.taskAssignment.updateMany({
      where: { taskId: task.id, status: 'ACTIVE', userId: { in: fromUserIds } },
      data: { status: 'TAKEN_OVER', removedAt: now },
    })
    if (!task.assignments.some((a) => a.userId === newOwner.id)) {
      await tx.taskAssignment.create({ data: { taskId: task.id, userId: newOwner.id, status: 'ACTIVE' } })
    }

    const takeover = await tx.takeover.create({
      data: {
        taskId: task.id,
        reason,
        status: 'COMPLETED',
        requestedById: params.actorId,
        approvedById: params.actorId,
        approvedAt: now,
        fromUserId: fromUserIds[0] ?? null,
        fromUserIds,
        targetUserId: newOwner.id,
      },
    })

    await tx.task.update({
      where: { id: task.id },
      data: { takenOverAt: now, statusUpdatedAt: now, atRiskAt: null },
    })

    await cancelReminders(tx, task.id, fromUserIds)
    await rescheduleReminders(tx, task.id, now)

    await notifyUsers(tx, fromUserIds, {
      type: 'TAKEOVER',
      title: 'Tugas dialihkan',
      message: `Tugas "${task.title}" diambil alih oleh ${newOwner.name}. Alasan: ${reason}`,
      taskId: task.id,
    })

    await tx.activityLog.create({
      data: {
        action: 'TASK_TAKEOVER',
        entityType: 'Task',
        entityId: task.id,
        actorId: params.actorId,
        details: { fromUserIds, toUserId: newOwner.id, reason },
      },
    })

    return takeover
  })
}
