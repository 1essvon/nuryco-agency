import type { Task, TaskPriority } from '@/services/task.service'
import { toDateInput, type ContentType, type TaskStatus } from './format'

export interface TaskFormValue {
  title: string
  description: string
  projectId: string
  briefId: string
  freelancerIds: string[]
  contentType: '' | ContentType
  platform: string
  format: string
  priority: TaskPriority
  deadline: string
  scheduledPostAt: string
  status: TaskStatus
}

export function toFormValue(task?: Task | null, defaults?: Partial<TaskFormValue>): TaskFormValue {
  return {
    title: task?.title ?? '',
    description: task?.description ?? '',
    projectId: task?.projectId ?? defaults?.projectId ?? '',
    briefId: task?.briefId ?? defaults?.briefId ?? '',
    freelancerIds: task?.assignments.filter((a) => a.status === 'ACTIVE').map((a) => a.user.id) ?? [],
    contentType: task?.contentType ?? '',
    platform: task?.platform ?? '',
    format: task?.format ?? '',
    priority: task?.priority ?? 'MEDIUM',
    deadline: task?.deadline ? toDateInput(new Date(task.deadline)) : '',
    scheduledPostAt: task?.scheduledPostAt ? toDateInput(new Date(task.scheduledPostAt)) : '',
    status: task?.status ?? 'TODO',
  }
}

/** Converts the form to the API payload (dates as ISO at local midnight / end of day). */
export function toTaskPayload(f: TaskFormValue, task: Task | null, initial?: TaskFormValue) {
  const iso = (d: string, endOfDay = false) => (d ? new Date(`${d}T${endOfDay ? '23:59:00' : '09:00:00'}`).toISOString() : null)
  return {
    title: f.title.trim(),
    description: f.description.trim() || null,
    projectId: f.projectId,
    briefId: f.briefId || null,
    freelancerIds: f.freelancerIds,
    contentType: f.contentType || null,
    platform: f.platform.trim() || null,
    format: f.format.trim() || null,
    priority: f.priority,
    // Only send dates that changed, so editing an old task does not trip the
    // "tenggat tidak boleh sebelum hari ini" rule.
    ...((!task || f.deadline !== initial?.deadline) && { deadline: iso(f.deadline, true) }),
    ...((!task || f.scheduledPostAt !== initial?.scheduledPostAt) && { scheduledPostAt: iso(f.scheduledPostAt) }),
    ...(task && f.status !== task.status && { status: f.status }),
  }
}
