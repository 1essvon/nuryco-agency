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
  const branchAcc: Record<string, { total: number; completed: number; late: number; onTime: number; revisions: number }> = {}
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
    const b = t.branchName ?? 'Tanpa cabang'
    branchAcc[b] ??= { total: 0, completed: 0, late: 0, onTime: 0, revisions: 0 }
    branchAcc[b].total++
    branchAcc[b].revisions += t.revisionCount
    if (c.completed) branchAcc[b].completed++
    if (c.late) branchAcc[b].late++
    if (c.onTime) branchAcc[b].onTime++
    return { ...t, ...c }
  })
  summary.avgRevisions = tasks.length ? Math.round((revisions / tasks.length) * 10) / 10 : 0
  const byBranch = Object.entries(branchAcc)
    .map(([branch, v]) => ({
      branch,
      total: v.total,
      completed: v.completed,
      late: v.late,
      progress: v.total ? Math.round((v.completed / v.total) * 100) : 0,
      onTimeRate: v.completed ? Math.round((v.onTime / v.completed) * 100) : 0,
      avgRevisions: v.total ? Math.round((v.revisions / v.total) * 10) / 10 : 0,
    }))
    .sort((a, b) => a.branch.localeCompare(b.branch))
  const byStatus = { TODO: 0, IN_PROGRESS: 0, REVIEW: 0, COMPLETED: 0 }
  for (const t of tasks) byStatus[t.status === 'REVISION' ? 'IN_PROGRESS' : t.status]++
  return { summary, byContentType, byBranch, byStatus, tasks: rows }
}
