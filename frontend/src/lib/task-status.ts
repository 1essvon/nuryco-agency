import type { TaskStatus } from './format'

/** Mirrors backend domain/task-status.ts: statuses that may be set by hand. */
const MANUAL: Record<TaskStatus, TaskStatus[]> = {
  TODO: ['IN_PROGRESS'],
  IN_PROGRESS: ['TODO'],
  REVISION: ['IN_PROGRESS'],
  REVIEW: [],
  COMPLETED: [],
}

export function manualStatusOptions(current: TaskStatus): TaskStatus[] {
  return [current, ...MANUAL[current]]
}
