import type { ContentType, TaskStatus } from '@prisma/client'

export interface ReportTask {
  id: string
  title: string
  status: TaskStatus
  contentType: ContentType | null
  deadline: Date | null
  scheduledPostAt: Date | null
  postedAt: Date | null
  revisionCount: number
  completedAt: Date | null
  projectName: string
  branchName: string | null
  assignee: string | null
}

export type ReportCategory = 'completed' | 'onTime' | 'late' | 'inProgress' | 'postLate'

export function classify(task: ReportTask, now = new Date()) {
  const completed = task.status === 'COMPLETED'
  const onTime = completed && (!task.deadline || (!!task.completedAt && task.completedAt <= task.deadline))
  const late =
    (completed && !onTime) || (!completed && !!task.deadline && task.deadline.getTime() < now.getTime())
  const postLate =
    !!task.scheduledPostAt &&
    ((task.postedAt && task.postedAt > task.scheduledPostAt) ||
      (!task.postedAt && task.scheduledPostAt.getTime() < now.getTime()))
  return { completed, onTime, late, inProgress: !completed, postLate: !!postLate }
}

/** UC-18 Laporan Progress summary for a set of tasks. */
export function summarize(tasks: ReportTask[], now = new Date()) {
  const summary = { total: tasks.length, completed: 0, onTime: 0, late: 0, inProgress: 0, postLate: 0, avgRevisions: 0 }
  const byContentType: Record<string, { total: number; completed: number; late: number }> = {}
  let revisions = 0
  const rows = tasks.map((t) => {
    const c = classify(t, now)
    if (c.completed) summary.completed++
    if (c.onTime) summary.onTime++
    if (c.late) summary.late++
    if (c.inProgress) summary.inProgress++
    if (c.postLate) summary.postLate++
    revisions += t.revisionCount
    const key = t.contentType ?? 'LAINNYA'
    byContentType[key] ??= { total: 0, completed: 0, late: 0 }
    byContentType[key].total++
    if (c.completed) byContentType[key].completed++
    if (c.late) byContentType[key].late++
    return { ...t, ...c }
  })
  summary.avgRevisions = tasks.length ? Math.round((revisions / tasks.length) * 10) / 10 : 0
  return { summary, byContentType, tasks: rows }
}
