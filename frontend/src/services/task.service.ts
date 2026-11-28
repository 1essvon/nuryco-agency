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
}

export interface UpdateTaskInput {
  title?: string
  description?: string | null
  projectId?: string
  freelancerIds?: string[]
  status?: TaskStatus
  priority?: TaskPriority
  deadline?: string | null
}

interface TasksResponse {
  success: boolean
  data: Task[]
  total: number
}

interface TaskResponse {
  success: boolean
  data: Task
}

export async function getTasks(): Promise<Task[]> {
  const response = await api.get<TasksResponse>('/tasks')
  return response.data.data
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
