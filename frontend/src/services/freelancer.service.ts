import api from '@/lib/api'

export interface Freelancer {
  id: string
  name: string
  email: string
  isActive: boolean
  createdAt: string
  _count: {
    assignments: number
    submissions: number
  }
}

export interface CreateFreelancerPayload {
  name: string
  email: string
  password: string
}

export interface UpdateFreelancerPayload {
  name: string
  email: string
}

export interface FreelancerPagination {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface FreelancerStats {
  total: number
  active: number
  inactive: number
  assignments: number
}

export interface FreelancersResponse {
  data: Freelancer[]
  pagination: FreelancerPagination
  stats: FreelancerStats
}

export interface GetFreelancersParams {
  page?: number
  limit?: number
  search?: string
}

export async function getFreelancers(
  params: GetFreelancersParams = {},
): Promise<FreelancersResponse> {
  const response = await api.get('/freelancers', { params })
  return response.data
}

export async function createFreelancer(
  payload: CreateFreelancerPayload,
) {
  const response = await api.post('/freelancers', payload)
  return response.data
}

export async function updateFreelancer(
  id: string,
  payload: UpdateFreelancerPayload,
) {
  const response = await api.put(`/freelancers/${id}`, payload)
  return response.data
}

export async function toggleFreelancerStatus(id: string) {
  const response = await api.patch(`/freelancers/${id}/status`)
  return response.data
}
