import api from '@/lib/api'

export type TaskStatus =
  | 'TODO'
  | 'IN_PROGRESS'
  | 'REVIEW'
  | 'REVISION'
  | 'COMPLETED'

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'

export interface TaskProject {
  id: string
  name: string
  status?: string
  branch?: { id: string; name: string } | null
  client?: {
    id: string
    name: string
  }
}

export interface TaskFreelancer {
  id: string
  name: string
  email: string
}

export interface TaskAssignment {
  id: string
  status: string
  userId: string
  taskId: string
  assignedAt: string
  removedAt: string | null
  user: TaskFreelancer
}

export interface TaskCreator {
  id: string
  name: string
}

export interface Task {
  id: string
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  deadline: string | null
  contentType: 'SCRIPT' | 'DESIGN' | 'VIDEO' | 'PHOTO' | null
  platform: string | null
  format: string | null
  scheduledPostAt: string | null
  briefId: string | null
  brief?: { id: string; title: string } | null
  revisionCount: number
  takenOverAt: string | null
  projectId: string
  createdById: string
  createdAt: string
  updatedAt: string
  project: TaskProject
  createdBy?: TaskCreator
  assignments: TaskAssignment[]
  submissions?: unknown[]
  assets?: unknown[]
  _count?: {
    submissions: number
    assets: number
  }
}

export interface CreateTaskInput {
  title: string
  description?: string
  projectId: string
  freelancerIds: string[]
  priority: TaskPriority
  deadline?: string | null
  contentType?: 'SCRIPT' | 'DESIGN' | 'VIDEO' | 'PHOTO' | null
  platform?: string | null
  format?: string | null
  scheduledPostAt?: string | null
  briefId?: string | null
}

export interface UpdateTaskInput {
  title?: string
  description?: string | null
  projectId?: string
  freelancerIds?: string[]
  status?: TaskStatus
  priority?: TaskPriority
  deadline?: string | null
  contentType?: 'SCRIPT' | 'DESIGN' | 'VIDEO' | 'PHOTO' | null
  platform?: string | null
  format?: string | null
  scheduledPostAt?: string | null
  briefId?: string | null
}

export interface TaskPagination {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface TaskStats {
  total: number
  todo: number
  inProgress: number
  review: number
  revision: number
  completed: number
}

export interface TaskListResponse {
  success: boolean
  data: Task[]
  pagination: TaskPagination
  stats: TaskStats
}

export interface GetTasksParams {
  page?: number
  limit?: number
  search?: string
  status?: TaskStatus | ''
  priority?: TaskPriority | ''
  projectId?: string
}

interface TaskResponse {
  success: boolean
  data: Task
}

export async function getTasks(
  params?: GetTasksParams,
): Promise<TaskListResponse> {
  const response = await api.get<TaskListResponse>('/tasks', { params })
  return response.data
}

export async function getTaskById(id: string): Promise<Task> {
  const response = await api.get<TaskResponse>(`/tasks/${id}`)
  return response.data.data
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const response = await api.post<TaskResponse>('/tasks', input)
  return response.data.data
}

export async function updateTask(
  id: string,
  input: UpdateTaskInput,
): Promise<Task> {
  const response = await api.put<TaskResponse>(`/tasks/${id}`, input)
  return response.data.data
}

export async function deleteTask(id: string): Promise<void> {
  await api.delete(`/tasks/${id}`)
}
