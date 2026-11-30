import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import axios from 'axios'
import {
  FolderKanban,
  Search,
  RefreshCw,
  Eye,
  BriefcaseBusiness,
  CalendarDays,
  CircleCheck,
  XCircle,
  Plus,
  Loader2,
} from 'lucide-react'
import {
  getProjects,
  getProjectById,
  createProject,
  type Project,
  type ProjectStatus,
  type ProjectPagination,
  type ProjectStats,
} from '@/services/project.service'
import { getClients, type Client } from '@/services/client.service'

const statusConfig: Record<ProjectStatus, {
  label: string
  className: string
  icon: typeof CircleCheck
}> = {
  ACTIVE: {
    label: 'Aktif',
    className: 'bg-emerald-50 text-emerald-700',
    icon: CircleCheck,
  },
  COMPLETED: {
    label: 'Selesai',
    className: 'bg-blue-50 text-blue-700',
    icon: CircleCheck,
  },
  ARCHIVED: {
    label: 'Diarsipkan',
    className: 'bg-amber-50 text-amber-700',
    icon: FolderKanban,
  },
}

function formatDate(date: string | null) {
  if (!date) return '-'

  return new Date(date).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

interface ProjectFormData {
  name: string
  description: string
  clientId: string
  branchId: string
  status: ProjectStatus
  startDate: string
  endDate: string
}

export default function ProjectPage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<ProjectPagination>({
    page: 1, limit: 10, total: 0, totalPages: 0,
  })
  const [stats, setStats] = useState<ProjectStats>({
    total: 0, active: 0, completed: 0, archived: 0,
  })
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  const [detailTarget, setDetailTarget] = useState<Project | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [clients, setClients] = useState<Client[]>([])
  const [clientLoading, setClientLoading] = useState(false)
  const [createLoading, setCreateLoading] = useState(false)
  const [createError, setCreateError] = useState('')

  const [formData, setFormData] = useState<ProjectFormData>({
    name: '',
    description: '',
    clientId: '',
    branchId: '',
    status: 'ACTIVE',
    startDate: '',
    endDate: '',
  })
  const loadRequestId = useRef(0)
  const detailRequestId = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const loadProjects = useCallback(async () => {
    const requestId = ++loadRequestId.current
    try {
      const response = await getProjects({
        page,
        limit: 10,
        search: debouncedSearch,
        status: statusFilter === 'ALL' ? '' : statusFilter as ProjectStatus,
      })

      if (requestId !== loadRequestId.current) return

      setProjects(response.data)
      setError('')
      setPagination(response.pagination)
      setStats(response.stats)

      if (response.pagination.totalPages > 0 &&
          page > response.pagination.totalPages) {
        setPage(response.pagination.totalPages)
      }
    } catch (err) {
      if (requestId !== loadRequestId.current) return
      console.error('Load projects error:', err)
      setError('Gagal memuat data project. Silakan coba lagi.')
    } finally {
      if (requestId === loadRequestId.current) setLoading(false)
    }
  }, [page, debouncedSearch, statusFilter])

  useEffect(() => {
    void Promise.resolve().then(() => {
      setLoading(true)
      return loadProjects()
    })
  }, [loadProjects])

  async function handleOpenCreateModal() {
    setShowCreateModal(true)
    setCreateError('')
    setClientLoading(true)

    try {
      const data = await getClients()
      setClients(data.data)
    } catch (err) {
      console.error('Load clients error:', err)
      setCreateError('Gagal memuat data client.')
    } finally {
      setClientLoading(false)
    }
  }

  function handleClientChange(clientId: string) {
    setFormData((current) => ({
      ...current,
      clientId,
      branchId: '',
    }))
  }

  async function handleCreateProject() {
    if (!formData.name.trim()) {
      setCreateError('Nama project wajib diisi.')
      return
    }

    if (!formData.clientId) {
      setCreateError('Client wajib dipilih.')
      return
    }

    if (
      formData.startDate &&
      formData.endDate &&
      formData.endDate < formData.startDate
    ) {
      setCreateError('Tanggal selesai tidak boleh sebelum tanggal mulai.')
      return
    }

    try {
      setCreateLoading(true)
      setCreateError('')

      await createProject({
        name: formData.name.trim(),
        description: formData.description.trim() || undefined,
        clientId: formData.clientId,
        branchId: formData.branchId || null,
        status: formData.status,
        startDate: formData.startDate || null,
        endDate: formData.endDate || null,
      })

      setShowCreateModal(false)
      setFormData({
        name: '',
        description: '',
        clientId: '',
        branchId: '',
        status: 'ACTIVE',
        startDate: '',
        endDate: '',
      })

      await loadProjects()
    } catch (err: unknown) {
      console.error('Create project error:', err)
      setCreateError(
        axios.isAxiosError<{ message?: string }>(err)
          ? err.response?.data?.message || 'Gagal membuat project. Silakan coba lagi.'
          : 'Gagal membuat project. Silakan coba lagi.',
      )
    } finally {
      setCreateLoading(false)
    }
  }

  async function handleViewDetail(project: Project) {
    const requestId = ++detailRequestId.current
    setDetailTarget(project)
    setSelectedProject(null)
    setDetailError('')
    setDetailLoading(true)

    try {
      const detail = await getProjectById(project.id)
      if (requestId !== detailRequestId.current) return
      setSelectedProject(detail)
    } catch (err) {
      if (requestId !== detailRequestId.current) return
      console.error('Load project detail error:', err)
      setDetailError('Gagal memuat detail project. Silakan coba kembali.')
    } finally {
      if (requestId === detailRequestId.current) setDetailLoading(false)
    }
  }

  function closeProjectDetail() {
    detailRequestId.current += 1
    setDetailTarget(null)
    setSelectedProject(null)
    setDetailError('')
    setDetailLoading(false)
  }

  const activeCount = stats.active
  const completedCount = stats.completed
  const archivedCount = stats.archived

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-[Montserrat,sans-serif] text-2xl font-bold text-[#1E293B]">
            Manajemen Project
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Kelola dan pantau seluruh project Nuryco.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleOpenCreateModal()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#6C2BDA] px-4 text-sm font-medium text-white transition hover:bg-[#5B21B6]"
          >
            <Plus size={16} />
            Tambah Project
          </button>

          <button
            type="button"
            onClick={() => {
              setLoading(true)
              void loadProjects()
            }}
            disabled={loading}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-medium text-[#475569] transition hover:bg-[#F8FAFC] disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Total Project"
          value={stats.total}
          icon={FolderKanban}
          iconClass="bg-[#F3EEFD] text-[#6C2BDA]"
        />
        <SummaryCard
          label="Project Aktif"
          value={activeCount}
          icon={CircleCheck}
          iconClass="bg-emerald-50 text-emerald-600"
        />
        <SummaryCard
          label="Project Selesai"
          value={completedCount}
          icon={CircleCheck}
          iconClass="bg-blue-50 text-blue-600"
        />
        <SummaryCard
          label="Project Diarsipkan"
          value={archivedCount}
          icon={FolderKanban}
          iconClass="bg-amber-50 text-amber-600"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"
          />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nama project, client, atau deskripsi..."
            className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white pl-10 pr-4 text-sm outline-none transition focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/10"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }}
          className="h-11 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm text-[#475569] outline-none focus:border-[#8B5CF6]"
        >
          <option value="ALL">Semua Status</option>
          <option value="ACTIVE">Aktif</option>
          <option value="COMPLETED">Selesai</option>
          <option value="ARCHIVED">Diarsipkan</option>
        </select>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              void loadProjects()
            }}
            className="ml-2 font-semibold underline"
          >
            Coba lagi
          </button>
        </div>
      )}

      {/* Project List */}
      <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <h2 className="font-[Montserrat,sans-serif] text-base font-semibold text-[#1E293B]">
            Daftar Project
          </h2>
          <span className="text-sm text-[#64748B]">
            {pagination.total} project
          </span>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#E7DEFE] border-t-[#6C2BDA]" />
            <p className="text-sm text-[#64748B]">Memuat project...</p>
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <FolderKanban size={40} className="text-[#CBD5E1]" />
            <h3 className="mt-3 font-semibold text-[#334155]">
              Project tidak ditemukan
            </h3>
            <p className="mt-1 text-sm text-[#94A3B8]">
              {search || statusFilter !== 'ALL'
                ? 'Coba ubah kata pencarian atau filter status.'
                : 'Belum ada project yang terdaftar.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {projects.map((project) => {
              const status =
                statusConfig[project.status] || statusConfig.ACTIVE
              const StatusIcon = status.icon

              return (
                <div
                  key={project.id}
                  className="flex flex-col gap-4 px-5 py-5 transition hover:bg-[#FAFAFC] lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFD] text-[#6C2BDA]">
                      <FolderKanban size={21} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="font-[Montserrat,sans-serif] font-semibold text-[#1E293B]">
                        {project.name}
                      </h3>

                      <p className="mt-1 line-clamp-2 text-sm text-[#64748B]">
                        {project.description || 'Tidak ada deskripsi project.'}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#64748B]">
                        <span className="inline-flex items-center gap-1.5">
                          <BriefcaseBusiness size={14} />
                          {project.client?.name || 'Client belum ditentukan'}
                        </span>

                        {project.branch && (
                          <span className="inline-flex items-center gap-1.5">
                            <FolderKanban size={14} />
                            {project.branch.name}
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays size={14} />
                          {formatDate(project.startDate)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 lg:justify-end">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ${status.className}`}
                    >
                      <StatusIcon size={14} />
                      {status.label}
                    </span>

                    <button
                      type="button"
                      onClick={() => void handleViewDetail(project)}
                      className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5E7EB] px-3 text-sm font-medium text-[#475569] transition hover:border-[#C4B5FD] hover:bg-[#F5F3FF] hover:text-[#6C2BDA]"
                    >
                      <Eye size={16} />
                      Detail
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {!loading && !error && pagination.total > 0 && (
          <div className="flex flex-col gap-3 border-t border-[#E5E7EB] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-[#64748B]">
              Menampilkan {(page - 1) * pagination.limit + 1}–
              {Math.min(page * pagination.limit, pagination.total)} dari {pagination.total} project
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || loading}
                className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm font-medium text-[#475569] disabled:opacity-40"
              >
                Sebelumnya
              </button>
              <span className="px-2 text-sm text-[#64748B]">
                {page} / {pagination.totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}
                disabled={page >= pagination.totalPages || loading}
                className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm font-medium text-[#475569] disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create Project Modal */}
      {showCreateModal && (
        <CreateProjectModal
          formData={formData}
          setFormData={setFormData}
          clients={clients}
          clientLoading={clientLoading}
          loading={createLoading}
          error={createError}
          onClientChange={handleClientChange}
          onSubmit={() => void handleCreateProject()}
          onClose={() => {
            if (!createLoading) {
              setShowCreateModal(false)
              setCreateError('')
            }
          }}
        />
      )}

      {/* Detail Modal */}
      {detailTarget && detailLoading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-detail-loading-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 id="project-detail-loading-title" className="text-lg font-bold text-gray-900">
              Detail Project
            </h2>
            <p className="mt-4 flex items-center gap-2 text-sm text-gray-600">
              <Loader2 className="animate-spin" size={18} />
              Memuat detail project...
            </p>
            <button type="button" onClick={closeProjectDetail} className="mt-6 rounded-lg border px-4 py-2 text-sm">
              Tutup
            </button>
          </div>
        </div>
      )}
      {detailTarget && detailError && !detailLoading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-detail-error-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 id="project-detail-error-title" className="text-lg font-bold text-gray-900">
              Detail Project
            </h2>
            <p role="alert" className="mt-4 text-sm text-red-600">{detailError}</p>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={closeProjectDetail} className="rounded-lg border px-4 py-2 text-sm">
                Tutup
              </button>
              <button type="button" onClick={() => void handleViewDetail(detailTarget)} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white">
                Coba lagi
              </button>
            </div>
          </div>
        </div>
      )}
      {selectedProject && !detailLoading && (
        <ProjectDetailModal
          project={selectedProject}
          onClose={closeProjectDetail}
        />
      )}
    </div>
  )
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  iconClass,
}: {
  label: string
  value: number
  icon: typeof FolderKanban
  iconClass: string
}) {
  return (
    <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[#64748B]">{label}</p>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconClass}`}>
          <Icon size={20} />
        </div>
      </div>
      <p className="mt-3 font-[Montserrat,sans-serif] text-2xl font-bold text-[#1E293B]">
        {value}
      </p>
    </div>
  )
}

function CreateProjectModal({
  formData,
  setFormData,
  clients,
  clientLoading,
  loading,
  error,
  onClientChange,
  onSubmit,
  onClose,
}: {
  formData: ProjectFormData
  setFormData: Dispatch<SetStateAction<ProjectFormData>>
  clients: Client[]
  clientLoading: boolean
  loading: boolean
  error: string
  onClientChange: (clientId: string) => void
  onSubmit: () => void
  onClose: () => void
}) {
  const selectedClient = clients.find(
    (client) => client.id === formData.clientId,
  )

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-project-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[#E5E7EB] p-6">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#8B5CF6]">
              Project Baru
            </p>
            <h2 id="create-project-title" className="mt-2 font-[Montserrat,sans-serif] text-xl font-bold text-[#1E293B]">
              Tambah Project
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Lengkapi informasi project baru.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-50"
          >
            <XCircle size={20} />
          </button>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault()
            onSubmit()
          }}
          className="flex flex-col gap-5 p-6"
        >
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#334155]">
              Nama Project <span className="text-red-500">*</span>
            </label>
            <input
              required
              value={formData.name}
              onChange={(event) =>
                setFormData((current) => ({
                  ...current,
                  name: event.target.value,
                }))
              }
              placeholder="Masukkan nama project"
              className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm outline-none focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/10"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#334155]">
              Deskripsi
            </label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(event) =>
                setFormData((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
              placeholder="Deskripsi atau detail project (opsional)"
              className="w-full resize-y rounded-xl border border-[#E5E7EB] p-3 text-sm outline-none focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/10"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#334155]">
                Client <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={formData.clientId}
                onChange={(event) => onClientChange(event.target.value)}
                disabled={clientLoading}
                className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm outline-none focus:border-[#8B5CF6] disabled:bg-[#F8FAFC]"
              >
                <option value="">
                  {clientLoading ? 'Memuat client...' : 'Pilih Client'}
                </option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#334155]">
                Branch
              </label>
              <select
                value={formData.branchId}
                onChange={(event) =>
                  setFormData((current) => ({
                    ...current,
                    branchId: event.target.value,
                  }))
                }
                disabled={!selectedClient || selectedClient.branches.length === 0}
                className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm outline-none focus:border-[#8B5CF6] disabled:bg-[#F8FAFC]"
              >
                <option value="">Tanpa Branch</option>
                {selectedClient?.branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
              {selectedClient && selectedClient.branches.length === 0 && (
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Client ini belum memiliki branch.
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#334155]">
              Status
            </label>
            <select
              value={formData.status}
              onChange={(event) =>
                setFormData((current) => ({
                  ...current,
                  status: event.target.value as ProjectStatus,
                }))
              }
              className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm outline-none focus:border-[#8B5CF6]"
            >
              <option value="ACTIVE">Aktif</option>
              <option value="COMPLETED">Selesai</option>
              <option value="ARCHIVED">Diarsipkan</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#334155]">
                Tanggal Mulai
              </label>
              <input
                type="date"
                value={formData.startDate}
                onChange={(event) =>
                  setFormData((current) => ({
                    ...current,
                    startDate: event.target.value,
                  }))
                }
                className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm outline-none focus:border-[#8B5CF6]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#334155]">
                Tanggal Selesai
              </label>
              <input
                type="date"
                value={formData.endDate}
                min={formData.startDate || undefined}
                onChange={(event) =>
                  setFormData((current) => ({
                    ...current,
                    endDate: event.target.value,
                  }))
                }
                className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm outline-none focus:border-[#8B5CF6]"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-[#E5E7EB] pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="h-10 rounded-xl border border-[#E5E7EB] px-5 text-sm font-medium text-[#475569] transition hover:bg-[#F8FAFC] disabled:opacity-50"
            >
              Batal
            </button>

            <button
              type="submit"
              disabled={loading || clientLoading}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#6C2BDA] px-5 text-sm font-medium text-white transition hover:bg-[#5B21B6] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <Plus size={16} />
                  Simpan Project
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function ProjectDetailModal({
  project,
  onClose,
}: {
  project: Project
  onClose: () => void
}) {
  const status = statusConfig[project.status] || statusConfig.ACTIVE
  const StatusIcon = status.icon

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-detail-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[#E5E7EB] p-6">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#8B5CF6]">
              Detail Project
            </p>
            <h2 id="project-detail-title" className="mt-2 font-[Montserrat,sans-serif] text-xl font-bold text-[#1E293B]">
              {project.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
          >
            <XCircle size={20} />
          </button>
        </div>

        <div className="flex flex-col gap-5 p-6">
          <div>
            <p className="text-xs font-medium text-[#94A3B8]">Status</p>
            <span
              className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ${status.className}`}
            >
              <StatusIcon size={14} />
              {status.label}
            </span>
          </div>

          <div>
            <p className="text-xs font-medium text-[#94A3B8]">Deskripsi</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-[#475569]">
              {project.description || 'Tidak ada deskripsi.'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DetailItem label="Client" value={project.client?.name || '-'} />
            <DetailItem label="Branch" value={project.branch?.name || '-'} />
            <DetailItem label="Dibuat oleh" value={project.createdBy?.name || '-'} />
            <DetailItem label="Tanggal Mulai" value={formatDate(project.startDate)} />
            <DetailItem label="Tanggal Selesai" value={formatDate(project.endDate)} />
            <DetailItem label="Dibuat pada" value={formatDate(project.createdAt)} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <CountCard
              label="Brief"
              value={project._count?.briefs ?? project.briefs?.length ?? 0}
            />
            <CountCard
              label="Task"
              value={project._count?.tasks ?? project.tasks?.length ?? 0}
            />
            <CountCard
              label="Asset"
              value={project._count?.assets ?? project.assets?.length ?? 0}
            />
          </div>

          <div className="flex justify-end border-t border-[#E5E7EB] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#6C2BDA] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#5B21B6]"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-[#F8FAFC] p-3">
      <p className="text-xs text-[#94A3B8]">{label}</p>
      <p className="mt-1 text-sm font-medium text-[#334155]">{value}</p>
    </div>
  )
}

function CountCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-[#E5E7EB] p-4 text-center">
      <p className="text-xs text-[#64748B]">{label}</p>
      <p className="mt-1 text-xl font-bold text-[#1E293B]">{value}</p>
    </div>
  )
}
