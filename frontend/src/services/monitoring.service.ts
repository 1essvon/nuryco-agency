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
    branch: MonitoringBranch
  }
  freelancers: MonitoringFreelancer[]
  helpRequests: MonitoringHelpRequest[]
  hasOpenHelpRequest: boolean
}

export interface MonitoringData {
  data: MonitoringTask[]
  total: number
}

export async function getMonitoringTasks(): Promise<MonitoringData> {
  const response = await api.get('/monitoring/tasks')

  return response.data
}
