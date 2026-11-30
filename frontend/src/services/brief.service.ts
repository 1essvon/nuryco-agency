import api from '@/lib/api'

export interface BriefProject {
  id: string
  name: string
  client: {
    id: string
    name: string
  }
  branch: {
    id: string
    name: string
  } | null
}

export interface Brief {
  id: string
  title: string
  content: string
  projectId: string
  createdById: string
  createdAt: string
  updatedAt: string
  project: BriefProject
  createdBy: {
    id: string
    name: string
  }
  assets: unknown[]
}

export interface BriefPagination {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface BriefStats {
  total: number
  projects: number
}

export interface BriefsResponse {
  success: boolean
  data: Brief[]
  pagination: BriefPagination
  stats: BriefStats
}

export interface GetBriefsParams {
  page?: number
  limit?: number
  search?: string
}

interface ProjectResponse {
  success: boolean
  data: BriefProject[]
  total: number
}

interface CreateBriefPayload {
  title: string
  content: string
  projectId: string
}

export async function getBriefs(
  params: GetBriefsParams = {},
): Promise<BriefsResponse> {
  const response = await api.get<BriefsResponse>('/briefs', { params })
  return response.data
}

export async function getProjects(): Promise<BriefProject[]> {
  const response = await api.get<ProjectResponse>('/projects')
  return response.data.data
}

export async function createBrief(
  payload: CreateBriefPayload,
): Promise<Brief> {
  const response = await api.post<{ success: boolean; data: Brief }>(
    '/briefs',
    payload,
  )

  return response.data.data
}

export async function deleteBrief(id: string): Promise<void> {
  await api.delete(`/briefs/${id}`)
}