import type { TaskStatus } from '@prisma/client'
import { daysUntil, deadlineState, noUpdateCutoff, type Settings } from './settings'

export const REVISION_ESCALATION_LIMIT = 4

/** Kanban column (UC-06, 4 columns). REVISION is shown under "Sedang Dikerjakan". */
export type KanbanColumn = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED'

export function kanbanColumn(status: TaskStatus): KanbanColumn {
  if (status === 'REVISION') return 'IN_PROGRESS'
  return status
}

export interface FlaggableTask {
  status: TaskStatus
  deadline: Date | null
  statusUpdatedAt: Date
  atRiskAt: Date | null
  takenOverAt: Date | null
  revisionCount: number
  scheduledPostAt?: Date | null
  postedAt?: Date | null
  helpRequests?: Array<{ status: string }>
}

export function taskFlags(task: FlaggableTask, settings: Settings, now = new Date()) {
  const done = task.status === 'COMPLETED'
  const state = done ? 'NONE' : deadlineState(task.deadline, settings, now)
  const waitingReview = task.status === 'REVIEW'
  return {
    column: kanbanColumn(task.status),
    needsRevision: task.status === 'REVISION',
    deadlineState: state,
    daysUntilDeadline: done ? null : daysUntil(task.deadline, now),
    isOverdue: state === 'OVERDUE',
    isAtRisk: !done && (task.atRiskAt !== null || (!waitingReview && (state === 'CRITICAL' || state === 'OVERDUE'))),
    noUpdate:
      settings.noUpdateDetection &&
      !done &&
      !waitingReview &&
      task.statusUpdatedAt.getTime() < noUpdateCutoff(settings, now).getTime(),
    helpOpen: (task.helpRequests ?? []).some((h) => h.status === 'OPEN'),
    takenOver: task.takenOverAt !== null,
    revisionExcess: task.revisionCount > REVISION_ESCALATION_LIMIT,
    postLate:
      !!task.scheduledPostAt && !task.postedAt && task.scheduledPostAt.getTime() < now.getTime(),
  }
}
