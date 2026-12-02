import type { NotificationType, Prisma, UserRole } from '@prisma/client'

type Db = Prisma.TransactionClient

export interface NotificationInput {
  type: NotificationType
  title: string
  message: string
  taskId?: string | null
}

export async function notifyUsers(db: Db, userIds: string[], n: NotificationInput) {
  const unique = [...new Set(userIds.filter(Boolean))]
  if (unique.length === 0) return
  await db.notification.createMany({
    data: unique.map((userId) => ({
      userId,
      type: n.type,
      title: n.title,
      message: n.message,
      taskId: n.taskId ?? null,
    })),
  })
}

/** Notifies every active user with one of the given roles. */
export async function notifyRoles(
  db: Db,
  roles: UserRole[],
  n: NotificationInput,
  excludeUserId?: string,
) {
  const users = await db.user.findMany({
    where: { role: { in: roles }, isActive: true, ...(excludeUserId && { id: { not: excludeUserId } }) },
    select: { id: true },
  })
  await notifyUsers(db, users.map((u) => u.id), n)
}

export async function activeAssigneeIds(db: Db, taskId: string): Promise<string[]> {
  const rows = await db.taskAssignment.findMany({
    where: { taskId, status: 'ACTIVE' },
    select: { userId: true },
  })
  return rows.map((r) => r.userId)
}
