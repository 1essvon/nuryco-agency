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

export async function getFreelancers(): Promise<Freelancer[]> {
  const response = await api.get('/freelancers')
  return response.data.data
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
