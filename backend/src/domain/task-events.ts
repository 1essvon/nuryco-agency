import type { Prisma, TaskStatus } from '@prisma/client'

type Tx = Prisma.TransactionClient

/**
 * Single place that changes a task's status. It always:
 *  - updates status + statusUpdatedAt (used by "tanpa pembaruan" detection),
 *  - clears the H-1 "at risk" flag (the task was updated),
 *  - writes a TaskStatusHistory row (RiwayatStatus).
 */
export async function changeTaskStatus(
  tx: Tx,
  params: {
    taskId: string
    from: TaskStatus | null
    to: TaskStatus
    byId: string | null
    note?: string
    extraData?: Prisma.TaskUpdateInput
  },
) {
  const now = new Date()
  const task = await tx.task.update({
    where: { id: params.taskId },
    data: {
      status: params.to,
      statusUpdatedAt: now,
      atRiskAt: null,
      ...(params.extraData ?? {}),
    },
  })
  await tx.taskStatusHistory.create({
    data: {
      taskId: params.taskId,
      fromStatus: params.from,
      toStatus: params.to,
      changedById: params.byId,
      note: params.note ?? null,
      changedAt: now,
    },
  })
  return task
}

/** Records activity (any update) without a status change. */
export async function touchTask(tx: Tx, taskId: string) {
  await tx.task.update({
    where: { id: taskId },
    data: { statusUpdatedAt: new Date(), atRiskAt: null },
  })
}
