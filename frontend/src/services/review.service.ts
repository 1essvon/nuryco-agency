import api from '@/lib/api'

export type SubmissionStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface ReviewFreelancer {
  id: string
  name: string
  email: string
}

export interface ReviewClient {
  name: string
}

export interface ReviewProject {
  id: string
  name: string
  client: ReviewClient
}

export interface ReviewTask {
  id: string
  title: string
  description: string | null
  status: string
  priority: string
  deadline: string | null
  project: ReviewProject
}

export interface ReviewRevision {
  id: string
  notes: string
  submissionId: string
  reviewerId: string
  createdAt: string
  reviewer: {
    id: string
    name: string
  }
}

export interface Submission {
  id: string
  status: SubmissionStatus
  fileUrl: string
  notes: string | null
  taskId: string
  submittedById: string
  submittedAt: string
  updatedAt: string
  task: ReviewTask
  submittedBy: ReviewFreelancer
  revisions: ReviewRevision[]
}

export interface ReviewPagination {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface ReviewStats {
  total: number
  pending: number
  approved: number
  rejected: number
}

export interface ReviewsResponse {
  success: boolean
  data: Submission[]
  pagination: ReviewPagination
  stats: ReviewStats
}

export interface GetReviewsParams {
  page?: number
  limit?: number
  search?: string
  status?: SubmissionStatus | ''
}

interface ReviewResponse {
  success: boolean
  data: Submission
}

export async function getReviews(
  params?: GetReviewsParams,
): Promise<ReviewsResponse> {
  const response = await api.get<ReviewsResponse>('/reviews', { params })
  return response.data
}

export async function getReviewById(id: string): Promise<Submission> {
  const response = await api.get<ReviewResponse>(`/reviews/${id}`)
  return response.data.data
}

export async function approveSubmission(id: string): Promise<Submission> {
  const response = await api.put<ReviewResponse>(`/reviews/${id}/approve`)
  return response.data.data
}

export async function rejectSubmission(
  id: string,
  notes: string,
): Promise<Submission> {
  const response = await api.put<ReviewResponse>(`/reviews/${id}/reject`, {
    notes,
  })
  return response.data.data
}
