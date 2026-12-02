import api from '@/lib/api'

export interface FreelancerPortalRevision {
  id: string
  notes: string
  createdAt: string
  reviewer: {
    id: string
    name: string
  }
}

export interface FreelancerPortalSubmission {
  id: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED'
  fileUrl: string
  notes: string | null
  submittedAt: string
  revisions: FreelancerPortalRevision[]
}

export interface FreelancerPortalTask {
  id: string
  title: string
  description: string | null
  status: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'REVISION' | 'COMPLETED'
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'
  deadline: string | null
  createdAt: string
  contentType: 'SCRIPT' | 'DESIGN' | 'VIDEO' | 'PHOTO' | null
  scheduledPostAt: string | null
  revisionCount: number
  takenOverAt: string | null
  brief: { id: string; title: string; content: string } | null
  helpRequests: Array<{ id: string; category: string; message: string; status: string; createdAt: string }>
  project: {
    id: string
    name: string
    client: {
      id: string
      name: string
    }
    branch: { id: string; name: string } | null
  }
  assignments: {
    assignedAt: string
  }[]
  assets: {
    id: string
    name: string
    fileUrl: string
    fileType: string | null
    fileSize: number | null
  }[]
  submissions: FreelancerPortalSubmission[]
}

export interface CreateSubmissionPayload {
  fileUrl: string
  notes?: string
}

export const freelancerPortalService = {
  async getTasks() {
    const response = await api.get('/freelancer-portal/tasks')
    return response.data.data as FreelancerPortalTask[]
  },

  async getTaskById(id: string) {
    const response = await api.get(`/freelancer-portal/tasks/${id}`)
    return response.data.data as FreelancerPortalTask
  },

  async createSubmission(id: string, payload: CreateSubmissionPayload) {
    const response = await api.post(
      `/freelancer-portal/tasks/${id}/submissions`,
      payload,
    )
    return response.data.data as FreelancerPortalSubmission
  },

  async getSubmissions() {
    const response = await api.get('/freelancer-portal/submissions')
    return response.data.data as FreelancerPortalSubmission[]
  },
}
