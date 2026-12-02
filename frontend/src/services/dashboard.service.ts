import api from '../lib/api'

export interface DashboardSummary {
  totalProjects: number
  activeProjects: number
  completedProjects: number
  atRiskProjects: number
}

export interface DashboardProject {
  id: string
  name: string
  branch: string | null
  freelancers: Array<{ id: string; name: string }>
  client: string
  status: string
  progress: number
  totalTasks: number
  completedTasks: number
  endDate: string | null
  isAtRisk: boolean
  hasOverdueTask: boolean
  hasOpenHelpRequest: boolean
}

export interface DashboardData {
  taskSummary: import('./workflow.service').DashboardTaskSummary
  summary: DashboardSummary
  projects: DashboardProject[]
  atRiskProjects: DashboardProject[]
}

export async function getDashboardSummary(): Promise<DashboardData> {
  const response = await api.get('/dashboard/summary')

  return response.data.data
}