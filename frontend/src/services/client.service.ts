import api from '@/lib/api'

export interface Branch {
  id: string
  name: string
  address: string | null
  clientId: string
}

export interface Client {
  id: string
  name: string
  description: string | null
  isActive: boolean
  branches: Branch[]
}

export interface ClientPagination {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface ClientStats {
  total: number
  totalBranches: number
}

export interface ClientsResponse {
  success: boolean
  data: Client[]
  pagination: ClientPagination
  stats: ClientStats
}

export interface GetClientsParams {
  page?: number
  limit?: number
  search?: string
}

export async function getClients(
  params: GetClientsParams = {},
): Promise<ClientsResponse> {
  const response = await api.get<ClientsResponse>('/clients', { params })
  return response.data
}

export interface CreateClientInput {
  name: string
  description?: string
}

export interface CreateBranchInput {
  name: string
  address?: string
}

interface ClientResponse {
  success: boolean
  data: Client
}

interface BranchResponse {
  success: boolean
  data: Branch
}

export async function createClient(
  input: CreateClientInput,
): Promise<Client> {
  const response = await api.post<ClientResponse>('/clients', input)
  return response.data.data
}

export async function createBranch(
  clientId: string,
  input: CreateBranchInput,
): Promise<Branch> {
  const response = await api.post<BranchResponse>(
    `/clients/${clientId}/branches`,
    input,
  )
  return response.data.data
}
