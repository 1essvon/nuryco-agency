/**
 * Client for the UML/Figma alignment endpoints (UC-02..UC-19).
 */
import api from '@/lib/api'
import type { ContentType, DeadlineState, TaskStatus } from '@/lib/format'

type Ok<T> = { success: boolean; data: T; message?: string }

export interface TaskFlags {
  column: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED'
  needsRevision: boolean
  deadlineState: DeadlineState
  daysUntilDeadline: number | null
  isOverdue: boolean
  isAtRisk: boolean
  noUpdate: boolean
  helpOpen: boolean
  takenOver: boolean
  revisionExcess: boolean
  postLate: boolean
}

export interface Person {
  id: string
  name: string
  role?: 'FOUNDER' | 'MANAGEMENT' | 'FREELANCER'
}

export interface KanbanTask {
  id: string
  title: string
  status: TaskStatus
  contentType: ContentType | null
  deadline: string | null
  scheduledPostAt: string | null
  revisionCount: number
  project: { id: string; name: string; client: string; branch: { id: string; name: string } | null }
  primaryAssignee: Person | null
  freelancers: Person[]
  hasOpenHelpRequest: boolean
  flags: TaskFlags
}

export interface KanbanResponse {
  data: KanbanTask[]
  filters: { projects: Person[]; branches: Person[]; assignees: Person[] }
  stats: { columns: Record<TaskFlags['column'], number> }
}

export const kanbanApi = {
  list: async (params: Record<string, string | undefined>) =>
    (await api.get<KanbanResponse>('/monitoring/tasks', { params: { limit: 200, ...params } })).data,
}

export interface DashboardTaskSummary {
  columns: Record<TaskFlags['column'], number>
  revision: number
  atRisk: number
  noUpdate: number
  helpNeeded: number
  revisionExcess: number
}

export interface TaskDetail {
  id: string
  title: string
  description: string | null
  status: TaskStatus
  contentType: ContentType | null
  deadline: string | null
  scheduledPostAt: string | null
  postedAt: string | null
  revisionCount: number
  takenOverAt: string | null
  project: { id: string; name: string; branch: { id: string; name: string } | null; client: { name: string } }
  brief: { id: string; title: string; content: string } | null
  createdBy: Person
  activeAssignments: Array<{ id: string; user: Person & { email: string } }>
  submissions: Array<{
    id: string
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED'
    fileUrl: string
    notes: string | null
    submittedAt: string
    reviewedAt: string | null
    submittedBy: Person
    reviewedBy: Person | null
    revisions: Array<{ id: string; notes: string; createdAt: string; reviewer: Person }>
  }>
  helpRequests: Array<{ id: string; category: string; message: string; status: string; createdAt: string; requestedBy: Person }>
  takeovers: Array<{ id: string; reason: string; createdAt: string; requestedBy: Person; fromUser: Person | null; targetUser: Person }>
  statusHistory: Array<{ id: string; fromStatus: TaskStatus | null; toStatus: TaskStatus; note: string | null; changedAt: string; changedBy: Person | null }>
  comments: TaskComment[]
  notifications: Array<{ id: string; type: string; title: string; createdAt: string; user: Person }>
  flags: TaskFlags
}

export interface TaskComment {
  id: string
  content: string
  createdAt: string
  author: Person
}

export const taskApi = {
  detail: async (id: string) => (await api.get<Ok<TaskDetail>>(`/tasks/${id}`)).data.data,
  takeover: async (id: string, newOwnerId: string, reason: string) =>
    (await api.post(`/tasks/${id}/takeover`, { newOwnerId, reason, confirm: true })).data,
  markPosted: async (id: string, posted: boolean) => (await api.patch(`/tasks/${id}/posted`, { posted })).data,
  comments: async (id: string) => (await api.get<Ok<TaskComment[]>>(`/tasks/${id}/comments`)).data.data,
  addComment: async (id: string, content: string) => (await api.post(`/tasks/${id}/comments`, { content })).data,
  approve: async (submissionId: string) => (await api.put(`/reviews/${submissionId}/approve`, {})).data,
  requestRevision: async (submissionId: string, notes: string) =>
    (await api.put(`/reviews/${submissionId}/reject`, { notes })).data,
}

export interface AppNotification {
  id: string
  title: string
  message: string
  type: string
  isRead: boolean
  createdAt: string
  task: { id: string; title: string; status: TaskStatus } | null
}

export type NotificationTab = 'all' | 'unread' | 'review' | 'escalation'

export const notificationApi = {
  list: async (tab: NotificationTab, limit = 50) =>
    (await api.get<{ data: AppNotification[]; unread: number }>('/notifications', { params: { tab, limit } })).data,
  read: async (id: string) => (await api.patch(`/notifications/${id}/read`, {})).data,
  readAll: async () => (await api.post('/notifications/read-all', {})).data,
}

export type EscalationType = 'HELP_REQUEST' | 'AT_RISK' | 'NO_UPDATE' | 'REVISION_EXCESS'
export interface Escalation {
  id: string
  type: EscalationType
  status: 'OPEN' | 'HANDLED' | 'DISMISSED'
  createdAt: string
  task: {
    id: string
    title: string
    status: TaskStatus
    deadline: string | null
    revisionCount: number
    project: { id: string; name: string; branch: { name: string } | null }
    assignments: Array<{ user: Person }>
  }
  helpRequest: { id: string; category: string; message: string; requestedBy: Person } | null
}

export const escalationApi = {
  list: async (type?: EscalationType) =>
    (await api.get<{ data: Escalation[]; counts: Record<EscalationType, number> }>('/escalations', { params: { type } })).data,
  resolve: async (id: string, action: 'HANDLE' | 'DISMISS', note?: string) =>
    (await api.patch(`/escalations/${id}`, { action, note })).data,
}

export interface CalendarEvent {
  taskId: string
  title: string
  status: TaskStatus
  kind: 'DEADLINE' | 'POSTING'
  date: string
  deadlineState: DeadlineState
  project: { id: string; name: string }
  primaryAssignee: Person | null
}

export const calendarApi = {
  list: async (from: string, to: string, projectId?: string) =>
    (await api.get<Ok<CalendarEvent[]>>('/calendar', { params: { from, to, projectId } })).data.data,
}

export type AssetCategory = 'BRAND' | 'REFERENCE' | 'TEMPLATE' | 'PHOTO' | 'FOOTAGE'
export interface Asset {
  id: string
  name: string
  fileUrl: string
  category: AssetCategory
  createdAt: string
  project: { id: string; name: string } | null
  uploadedBy: Person
}

export const assetApi = {
  list: async (params: { category?: string; search?: string }) => (await api.get<Ok<Asset[]>>('/assets', { params })).data.data,
  create: async (body: { name: string; fileUrl: string; category: AssetCategory; projectId?: string | null; confirmDuplicate?: boolean }) =>
    (await api.post<Ok<Asset>>('/assets', body)).data,
  remove: async (id: string) => (await api.delete(`/assets/${id}`, { params: { confirm: 'true' } })).data,
  download: async (id: string) => (await api.post<Ok<{ url: string; name: string }>>(`/assets/${id}/download`, {})).data.data,
}

export interface ReportRow {
  id: string
  title: string
  status: TaskStatus
  contentType: ContentType | null
  deadline: string | null
  completedAt: string | null
  projectName: string
  branchName: string | null
  assignee: string | null
  revisionCount: number
  completed: boolean
  onTime: boolean
  late: boolean
  postLate: boolean
}

export interface ProgressReport {
  period: { from: string; to: string }
  summary: { total: number; completed: number; onTime: number; late: number; inProgress: number; postLate: number; avgRevisions: number }
  byBranch: Array<{ branch: string; total: number; completed: number; late: number; progress: number; onTimeRate: number; avgRevisions: number }>
  byStatus: Record<TaskFlags['column'], number>
  tasks: ReportRow[]
}

export const reportApi = {
  progress: async (params: { from: string; to: string; branchId?: string }) =>
    (await api.get<Ok<ProgressReport>>('/reports/progress', { params })).data.data,
  csv: async (params: { from: string; to: string; branchId?: string }) =>
    (await api.get<Blob>('/reports/progress.csv', { params, responseType: 'blob' })).data,
}

export interface PayrollLine {
  freelancerId: string
  freelancerName: string
  specialization: 'WRITER' | 'DESIGNER' | 'EDITOR' | null
  completedCount: number
  onTimeCount: number
  onTimeRate: number
  avgRevisions: number
  rate: number | null
  baseAmount: number | null
  adjustment: number
  adjustmentNote: string | null
  total: number | null
}

export interface PayrollRecap {
  period: string
  saved: { id: string; createdAt: string; createdBy: Person } | null
  lines: PayrollLine[]
  missingRates: string[]
  totals: { completed: number; freelancers: number; onTimeRate: number | null; baseAmount: number | null; adjustment: number; total: number | null }
}

export interface FreelancerPayroll {
  period: string
  saved: boolean
  freelancer: { id: string; name: string; specialization: PayrollLine['specialization']; rate: number | null }
  summary: { completed: number; onTimeRate: number | null; avgRevisions: number; baseAmount: number | null; adjustment: number; adjustmentNote: string | null; total: number | null }
  works: Array<{ taskId: string; title: string; branch: string; completedAt: string; revisionCount: number; onTime: boolean; honor: number | null }>
}

export interface PayrollAdjustment {
  amount: number
  note: string
}

export const payrollApi = {
  get: async (period: string) => (await api.get<Ok<PayrollRecap>>('/payroll', { params: { period } })).data.data,
  freelancer: async (id: string, period: string) =>
    (await api.get<Ok<FreelancerPayroll>>(`/payroll/freelancers/${id}`, { params: { period } })).data.data,
  save: async (period: string, adjustments: Record<string, PayrollAdjustment>) =>
    (await api.post('/payroll', {
      period,
      adjustments: Object.entries(adjustments).map(([freelancerId, a]) => ({ freelancerId, amount: a.amount, note: a.note })),
    })).data,
  exportCsv: async (period: string) => (await api.get<Blob>('/payroll/export.csv', { params: { period }, responseType: 'blob' })).data,
}

export interface ManagedUser {
  id: string
  name: string
  email: string
  phone: string | null
  role: 'FOUNDER' | 'MANAGEMENT' | 'FREELANCER'
  specialization: 'WRITER' | 'DESIGNER' | 'EDITOR' | null
  ratePerWork: string | number | null
  isActive: boolean
  lockedUntil: string | null
  activeTaskCount: number
  branches: string[]
}

export const userApi = {
  list: async (search?: string) => (await api.get<Ok<ManagedUser[]>>('/users', { params: { search } })).data.data,
  create: async (body: Record<string, unknown>) => (await api.post('/users', body)).data,
  update: async (id: string, body: Record<string, unknown>) => (await api.put(`/users/${id}`, body)).data,
  setStatus: async (id: string, body: { isActive: boolean; confirm?: boolean; takeoverToUserId?: string; takeoverReason?: string }) =>
    (await api.patch(`/users/${id}/status`, body)).data,
  unlock: async (id: string) => (await api.post(`/users/${id}/unlock`, {})).data,
  resetPassword: async (id: string, password: string) => (await api.post(`/users/${id}/reset-password`, { password })).data,
}

export interface SystemSettings {
  reminderH7Enabled: boolean
  reminderH3Enabled: boolean
  escalationH1Enabled: boolean
  noUpdateDetection: boolean
  latePostingWarning: boolean
  dailyEmailDigest: boolean
  nearDeadlineDays: number
  criticalDeadlineDays: number
  noUpdateDays: number
}

export const settingsApi = {
  get: async () => (await api.get<Ok<SystemSettings>>('/settings')).data.data,
  save: async (body: Partial<SystemSettings>) => (await api.put<Ok<SystemSettings>>('/settings', body)).data,
}

export const portalApi = {
  setStatus: async (taskId: string, status: TaskStatus) => (await api.patch(`/freelancer-portal/tasks/${taskId}/status`, { status })).data,
  submitDraft: async (taskId: string, fileUrl: string, notes?: string) =>
    (await api.post(`/freelancer-portal/tasks/${taskId}/submissions`, { fileUrl, notes })).data,
  requestHelp: async (taskId: string, category: string, message: string) =>
    (await api.post(`/freelancer-portal/tasks/${taskId}/help`, { category, message })).data,
  cancelHelp: async (id: string) => (await api.delete(`/freelancer-portal/help/${id}`)).data,
  briefs: async () =>
    (await api.get<Ok<Array<{ id: string; title: string; content: string; updatedAt: string; project: Person; createdBy: Person; tasks: Array<{ id: string; title: string; status: TaskStatus; deadline: string | null }> }>>>('/freelancer-portal/briefs')).data.data,
  report: async (from: string, to: string) =>
    (await api.get<Ok<{ completed: number; onTime: number; late: number; active: number; revisionsRequested: number; avgRevisions: number; byContentType: Record<string, number>; tasks: Array<{ id: string; title: string; deadline: string | null; revisionCount: number; contentType: ContentType | null; completedAt: string }> }>>('/freelancer-portal/report', { params: { from, to } })).data.data,
  history: async () =>
    (await api.get<Ok<Array<{ id: string; title: string; status: TaskStatus; deadline: string | null; revisionCount: number; contentType: ContentType | null; updatedAt: string; takenOverAt: string | null; project: Person; assignments: Array<{ status: string }> }>>>('/freelancer-portal/history')).data.data,
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export const staffApi = {
  list: async () => (await api.get<Ok<Person[]>>('/staff')).data.data,
}

// ---- Brief & Content Planner (FH-10 / FH-10c) -------------------------------

export type PlannerColumnType = 'TEXT' | 'DATE' | 'SELECT' | 'URL' | 'NUMBER'
export interface PlannerColumn {
  id: string
  name: string
  type: PlannerColumnType
  options?: string[]
}

export interface PlannerRow {
  taskId?: string
  deadline: string | null
  platform: string | null
  format: string | null
  title: string
  description: string | null
  freelancer: Person | null
  status?: TaskStatus
  takenOver?: boolean
  values: Record<string, string>
}

export interface PlannerData {
  brief: { id: string; title: string; content: string; updatedAt: string; project: { id: string; name: string; status: string; branch: { id: string; name: string } | null } }
  columns: PlannerColumn[]
  rows: PlannerRow[]
  freelancers: Array<Person & { specialization: string | null }>
}

export interface BriefCard {
  id: string
  title: string
  content: string
  projectId: string
  project: { id: string; name: string; status: string; branch: { id: string; name: string } | null }
  taskCount: number
  completedCount: number
  freelancers: Person[]
  linkCount: number
}

export const briefApi = {
  list: async (scope: 'all' | 'active' | 'archived', search?: string) =>
    (await api.get<{ data: BriefCard[] }>('/briefs', { params: { limit: 100, scope: scope === 'all' ? undefined : scope, search } })).data.data,
  create: async (body: { title: string; projectId: string }) => (await api.post<Ok<{ id: string }>>('/briefs', body)).data.data,
  remove: async (id: string) => (await api.delete(`/briefs/${id}`)).data,
  planner: async (id: string) => (await api.get<Ok<PlannerData>>(`/briefs/${id}/planner`)).data.data,
  savePlanner: async (
    id: string,
    body: {
      content?: string
      columns: PlannerColumn[]
      rows: Array<Omit<PlannerRow, 'freelancer' | 'status' | 'takenOver' | 'deadline'> & { freelancerId: string | null; deadline?: string | null }>
    },
  ) => (await api.put<Ok<{ created: number; updated: number }>>(`/briefs/${id}/planner`, body)).data,
}

// ---- Proyek Cabang (FH-07, UC-03) -------------------------------------------

export interface ProjectInput {
  name: string
  description?: string | null
  clientId?: string
  branchId?: string | null
  status?: 'ACTIVE' | 'COMPLETED'
  startDate?: string | null
  endDate?: string | null
}

export const projectApi = {
  create: async (body: ProjectInput) => (await api.post<Ok<{ id: string }>>('/projects', body)).data,
  update: async (id: string, body: Partial<ProjectInput>) => (await api.put<Ok<{ id: string }>>(`/projects/${id}`, body)).data,
  archive: async (id: string) => (await api.post(`/projects/${id}/archive`, {})).data,
}

// ---- Antrean Review (FH-11) -------------------------------------------------

export interface ReviewQueue {
  stats: { pending: number; inRevision: number; approvedThisWeek: number }
  pending: Array<{ id: string; submittedAt: string; taskId: string; version: number; submittedBy: Person; task: { id: string; title: string; status: TaskStatus; revisionCount: number; project: { name: string; branch: { name: string } | null } } }>
  recent: Array<{ id: string; status: 'APPROVED' | 'REJECTED'; reviewedAt: string; taskId: string; submittedBy: Person; reviewedBy: Person | null; task: { id: string; title: string; status: TaskStatus } }>
}

export const reviewQueueApi = {
  get: async () => (await api.get<Ok<ReviewQueue>>('/reviews/queue')).data.data,
}
