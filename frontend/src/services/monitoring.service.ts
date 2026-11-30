import api from '../lib/api'

export interface MonitoringFreelancer {
  id: string
  name: string
}

export interface MonitoringBranch {
  id: string
  name: string
}

export interface MonitoringHelpRequest {
  id: string
  message: string
  requestedById: string
}

export interface MonitoringTask {
  id: string
  title: string
  description: string | null
  status: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'REVISION' | 'COMPLETED'
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'
  deadline: string | null
  project: {
    id: string
    name: string
    client: string
    branch: MonitoringBranch | null
  }
  freelancers: MonitoringFreelancer[]
  helpRequests: MonitoringHelpRequest[]
  hasOpenHelpRequest: boolean
}

export interface MonitoringPagination {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface MonitoringStats {
  total: number
  status: {
    TODO: number
    IN_PROGRESS: number
    REVIEW: number
    REVISION: number
    COMPLETED: number
  }
  priority: {
    LOW: number
    MEDIUM: number
    HIGH: number
    URGENT: number
  }
}

export interface MonitoringData {
  success: boolean
  data: MonitoringTask[]
  branches: MonitoringBranch[]
  pagination: MonitoringPagination
  stats: MonitoringStats
}

export interface GetMonitoringParams {
  page?: number
  limit?: number
  search?: string
  status?: MonitoringTask['status'] | ''
  priority?: MonitoringTask['priority'] | ''
  branchId?: string
}

export async function getMonitoringTasks(
  params?: GetMonitoringParams,
): Promise<MonitoringData> {
  const response = await api.get<MonitoringData>('/monitoring/tasks', {
    params,
  })

  return response.data
}
