import api from '@/lib/api'

export type ProjectStatus = 'ACTIVE' | 'COMPLETED' | 'ARCHIVED'

export interface CreateProjectInput {
  name: string
  description?: string
  clientId: string
  branchId?: string | null
  status: ProjectStatus
  startDate?: string | null
  endDate?: string | null
}

export interface ProjectClient {
  id: string
  name: string
}

export interface ProjectBranch {
  id: string
  name: string
}

export interface ProjectCreator {
  id: string
  name: string
}

export interface Project {
  id: string
  name: string
  description: string | null
  status: ProjectStatus
  startDate: string | null
  endDate: string | null
  clientId: string
  branchId: string | null
  createdById: string
  createdAt: string
  updatedAt: string
  client: ProjectClient
  branch: ProjectBranch | null
  createdBy: ProjectCreator
  briefs?: unknown[]
  tasks?: unknown[]
  assets?: unknown[]
  _count?: {
    briefs: number
    tasks: number
    assets: number
  }
}

export interface ProjectPagination {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface ProjectStats {
  total: number
  active: number
  completed: number
  archived: number
}

export interface ProjectsResponse {
  success: boolean
  data: Project[]
  pagination: ProjectPagination
  stats: ProjectStats
}

export interface GetProjectsParams {
  page?: number
  limit?: number
  search?: string
  status?: ProjectStatus | ''
}

interface ProjectResponse {
  success: boolean
  data: Project
}

export async function getProjects(
  params: GetProjectsParams = {},
): Promise<ProjectsResponse> {
  const response = await api.get<ProjectsResponse>('/projects', { params })
  return response.data
}

export async function getProjectById(id: string): Promise<Project> {
  const response = await api.get<ProjectResponse>(`/projects/${id}`)
  return response.data.data
}

export async function createProject(
  input: CreateProjectInput,
): Promise<Project> {
  const response = await api.post<ProjectResponse>('/projects', input)
  return response.data.data
}
