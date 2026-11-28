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

interface ClientsResponse {
  success: boolean
  data: Client[]
}

export async function getClients(): Promise<Client[]> {
  const response = await api.get<ClientsResponse>('/clients')
  return response.data.data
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
