import type { NotificationType, Prisma } from '@prisma/client'

type Db = Prisma.TransactionClient

const DAY_MS = 24 * 60 * 60 * 1000

/** UC-10: reminders sent this many days before the deadline. */
export const REMINDER_OFFSETS: Array<{ days: number; type: NotificationType }> = [
  { days: 7, type: 'H_7' },
  { days: 3, type: 'H_3' },
  { days: 1, type: 'H_1' },
]

/**
 * Pure planner: which reminders are still relevant for this deadline.
 * Reminders whose send time has already passed are skipped, so a task whose
 * deadline is less than 7 days away only gets H-3/H-1 (or just H-1).
 */
export function planReminders(
  deadline: Date | null,
  now = new Date(),
): Array<{ type: NotificationType; sendAt: Date }> {
  if (!deadline) return []
  return REMINDER_OFFSETS.map(({ days, type }) => ({
    type,
    sendAt: new Date(deadline.getTime() - days * DAY_MS),
  })).filter((r) => r.sendAt.getTime() > now.getTime())
}

/** Cancels every pending reminder of a task (task done, handed over, or rescheduled). */
export async function cancelReminders(db: Db, taskId: string, userIds?: string[]) {
  await db.scheduledNotification.updateMany({
    where: {
      taskId,
      status: 'PENDING',
      ...(userIds && { userId: { in: userIds } }),
    },
    data: { status: 'CANCELLED' },
  })
}

/**
 * (Re)computes the reminder schedule of a task for its current active
 * assignees. Safe to call any number of times: pending rows are cancelled and
 * recreated from the current deadline.
 */
export async function rescheduleReminders(db: Db, taskId: string, now = new Date()) {
  await cancelReminders(db, taskId)
  const task = await db.task.findUnique({
    where: { id: taskId },
    select: {
      status: true,
      deadline: true,
      assignments: { where: { status: 'ACTIVE' }, select: { userId: true } },
    },
  })
  if (!task || task.status === 'COMPLETED') return 0

  const plan = planReminders(task.deadline, now)
  const rows = task.assignments.flatMap(({ userId }) =>
    plan.map((p) => ({ taskId, userId, type: p.type, sendAt: p.sendAt })),
  )
  if (rows.length > 0) await db.scheduledNotification.createMany({ data: rows })
  return rows.length
}
