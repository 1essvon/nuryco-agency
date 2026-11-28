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

interface BriefResponse {
  success: boolean
  data: Brief[]
  total: number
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

export async function getBriefs(): Promise<Brief[]> {
  const response = await api.get<BriefResponse>('/briefs')
  return response.data.data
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