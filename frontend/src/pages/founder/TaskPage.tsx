import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ClipboardList,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  CalendarDays,
  Users,
  FolderKanban,
  Loader2,
} from 'lucide-react'
import {
  getTasks,
  createTask,
  updateTask,
  deleteTask,
  type Task,
  type TaskStatus,
  type TaskPriority,
  type TaskStats,
  type TaskPagination,
} from '@/services/task.service'
import { getProjects, type Project } from '@/services/project.service'
import { getFreelancers, type Freelancer } from '@/services/freelancer.service'

const statusLabels: Record<TaskStatus, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  REVIEW: 'Review',
  REVISION: 'Revision',
  COMPLETED: 'Completed',
}

const priorityLabels: Record<TaskPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
}

const statusColors: Record<TaskStatus, string> = {
  TODO: 'bg-gray-100 text-gray-600',
  IN_PROGRESS: 'bg-blue-100 text-blue-700',
  REVIEW: 'bg-amber-100 text-amber-700',
  REVISION: 'bg-red-100 text-red-700',
  COMPLETED: 'bg-green-100 text-green-700',
}

const priorityColors: Record<TaskPriority, string> = {
  LOW: 'bg-gray-100 text-gray-600',
  MEDIUM: 'bg-blue-100 text-blue-700',
  HIGH: 'bg-orange-100 text-orange-700',
  URGENT: 'bg-red-100 text-red-700',
}

interface FormData {
  title: string
  description: string
  projectId: string
  freelancerIds: string[]
  priority: TaskPriority
  deadline: string
  status: TaskStatus
}

const emptyForm: FormData = {
  title: '',
  description: '',
  projectId: '',
  freelancerIds: [],
  priority: 'MEDIUM',
  deadline: '',
  status: 'TODO',
}

function formatDate(date: string | null) {
  if (!date) return '-'

  return new Date(date).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export default function TaskPage() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [freelancers, setFreelancers] = useState<Freelancer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [priorityFilter, setPriorityFilter] = useState('ALL')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<TaskPagination>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  })
  const [stats, setStats] = useState<TaskStats>({
    total: 0,
    todo: 0,
    inProgress: 0,
    review: 0,
    revision: 0,
    completed: 0,
  })
  const [modalOpen, setModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [form, setForm] = useState<FormData>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null)
  const loadRequestId = useRef(0)

  const loadData = useCallback(async () => {
    const requestId = ++loadRequestId.current

    try {
      const [taskResponse, projectData, freelancerData] = await Promise.all([
        getTasks({
          page,
          limit: 10,
          search: debouncedSearch,
          status: statusFilter === 'ALL' ? '' : (statusFilter as TaskStatus),
          priority:
            priorityFilter === 'ALL' ? '' : (priorityFilter as TaskPriority),
        }),
        getProjects(),
        getFreelancers(),
      ])

      if (requestId !== loadRequestId.current) return

      const lastPage = Math.max(1, taskResponse.pagination.totalPages)

      if (page > lastPage) {
        setPage(lastPage)
        return
      }

      setTasks(taskResponse.data)
      setError('')
      setPagination(taskResponse.pagination)
      setStats(taskResponse.stats)
      setProjects(projectData.data)
      setFreelancers(freelancerData.data.filter((f) => f.isActive))
    } catch {
      if (requestId !== loadRequestId.current) return
      setError('Gagal memuat data task. Pastikan backend berjalan.')
    } finally {
      if (requestId === loadRequestId.current) setLoading(false)
    }
  }, [page, debouncedSearch, statusFilter, priorityFilter])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)

    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    void Promise.resolve().then(() => {
      setLoading(true)
      return loadData()
    })
  }, [loadData])

  const totalTasks = stats.total
  const todoTasks = stats.todo
  const progressTasks = stats.inProgress
  const reviewTasks = stats.review
  const completedTasks = stats.completed

  function openCreateModal() {
    setEditingTask(null)
    setForm(emptyForm)
    setError('')
    setModalOpen(true)
  }

  function openEditModal(task: Task) {
    setEditingTask(task)

    setForm({
      title: task.title,
      description: task.description || '',
      projectId: task.projectId,
      freelancerIds: task.assignments.map((a) => a.userId),
      priority: task.priority,
      deadline: task.deadline
        ? new Date(task.deadline).toISOString().slice(0, 16)
        : '',
      status: task.status,
    })

    setError('')
    setModalOpen(true)
  }

  function closeModal() {
    setModalOpen(false)
    setEditingTask(null)
    setForm(emptyForm)
    setError('')
  }

  function toggleFreelancer(id: string) {
    if (saving) return

    setForm((current) => ({
      ...current,
      freelancerIds: current.freelancerIds.includes(id)
        ? current.freelancerIds.filter((item) => item !== id)
        : [...current.freelancerIds, id],
    }))
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSaving(true)
    setError('')

    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        projectId: form.projectId,
        freelancerIds: form.freelancerIds,
        priority: form.priority,
        deadline: form.deadline
          ? new Date(form.deadline).toISOString()
          : null,
      }

      if (editingTask) {
        await updateTask(editingTask.id, {
          ...payload,
          status: form.status,
        })
      } else {
        await createTask(payload)
      }

      closeModal()
      await loadData()
    } catch {
      setError('Gagal menyimpan task. Periksa data dan koneksi backend.')
    } finally {
      setSaving(false)
    }
  }

  function handleDelete(task: Task) {
    setDeleteTarget(task)
  }

  async function confirmDelete() {
    if (!deleteTarget) return

    try {
      await deleteTask(deleteTarget.id)
      setDeleteTarget(null)
      await loadData()
    } catch {
      setError('Gagal menghapus task.')
      setDeleteTarget(null)
    }
  }

  async function handleStatusChange(task: Task, status: TaskStatus) {
    try {
      await updateTask(task.id, { status })
      await loadData()
    } catch {
      setError('Gagal mengubah status task.')
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Manajemen Task
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Kelola tugas project dan penugasan freelancer.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="flex items-center justify-center gap-2 rounded-xl bg-[#6C2BDA] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5820B8]"
        >
          <Plus size={18} />
          Tambah Task
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          {
            label: 'Total Task',
            value: totalTasks,
            icon: ClipboardList,
            color: 'bg-purple-100 text-purple-600',
          },
          {
            label: 'To Do',
            value: todoTasks,
            icon: Clock,
            color: 'bg-gray-100 text-gray-600',
          },
          {
            label: 'In Progress',
            value: progressTasks,
            icon: AlertCircle,
            color: 'bg-blue-100 text-blue-600',
          },
          {
            label: 'Review',
            value: reviewTasks,
            icon: Users,
            color: 'bg-amber-100 text-amber-600',
          },
          {
            label: 'Completed',
            value: completedTasks,
            icon: CheckCircle2,
            color: 'bg-green-100 text-green-600',
          },
        ].map((item) => {
          const Icon = item.icon

          return (
            <div
              key={item.label}
              className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">{item.label}</span>
                <div className={`rounded-lg p-2 ${item.color}`}>
                  <Icon size={17} />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold text-gray-900">
                {item.value}
              </p>
            </div>
          )
        })}
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari task, project, atau freelancer..."
              className="w-full rounded-xl border border-gray-200 py-3 pl-10 pr-4 text-sm outline-none focus:border-[#6C2BDA]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
            className="rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-[#6C2BDA]"
          >
            <option value="ALL">Semua Status</option>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value)
              setPage(1)
            }}
            className="rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-[#6C2BDA]"
          >
            <option value="ALL">Semua Prioritas</option>
            {Object.entries(priorityLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && !modalOpen && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
          {error}
        </div>
      )}

      {/* Task Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-3 py-16 text-gray-500">
            <Loader2 size={20} className="animate-spin" />
            Memuat task...
          </div>
        ) : tasks.length === 0 ? (
          <div className="py-16 text-center">
            <ClipboardList className="mx-auto mb-3 text-gray-300" size={40} />
            <p className="font-medium text-gray-600">Belum ada task</p>
            <p className="mt-1 text-sm text-gray-400">
              Tambahkan task baru atau ubah filter pencarian.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left">
              <thead className="border-b border-gray-100 bg-gray-50">
                <tr>
                  {[
                    'Task',
                    'Project',
                    'Freelancer',
                    'Deadline',
                    'Prioritas',
                    'Status',
                    'Aksi',
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="px-5 py-4 text-xs font-semibold uppercase tracking-wide text-gray-500"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {tasks.map((task) => (
                  <tr key={task.id} className="transition hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-gray-800">
                        {task.title}
                      </p>
                      {task.description && (
                        <p className="mt-1 max-w-[220px] truncate text-xs text-gray-400">
                          {task.description}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <FolderKanban size={15} className="text-purple-500" />
                        {task.project.name}
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      {task.assignments.length === 0 ? (
                        <span className="text-xs text-gray-400">
                          Belum ditugaskan
                        </span>
                      ) : (
                        <div className="flex flex-col gap-1">
                          {task.assignments.slice(0, 2).map((assignment) => (
                            <span
                              key={assignment.id}
                              className="text-sm text-gray-600"
                            >
                              {assignment.user.name}
                            </span>
                          ))}
                          {task.assignments.length > 2 && (
                            <span className="text-xs text-gray-400">
                              +{task.assignments.length - 2} lainnya
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <CalendarDays size={15} className="text-gray-400" />
                        {formatDate(task.deadline)}
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${priorityColors[task.priority]}`}
                      >
                        {priorityLabels[task.priority]}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <select
                        value={task.status}
                        onChange={(e) =>
                          handleStatusChange(task, e.target.value as TaskStatus)
                        }
                        className={`rounded-full border-0 px-3 py-1.5 text-xs font-semibold outline-none ${statusColors[task.status]}`}
                      >
                        {Object.entries(statusLabels).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEditModal(task)}
                          title="Edit task"
                          className="rounded-lg p-2 text-gray-500 transition hover:bg-purple-50 hover:text-[#6C2BDA]"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          onClick={() => handleDelete(task)}
                          title="Hapus task"
                          className="rounded-lg p-2 text-gray-500 transition hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && pagination.total > 0 && (
          <div className="flex flex-col gap-3 border-t border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-gray-500">
              Menampilkan {(pagination.page - 1) * pagination.limit + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} dari {pagination.total} task
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
                className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Sebelumnya
              </button>

              <span className="px-2 text-xs font-medium text-gray-500">
                Halaman {pagination.page} / {Math.max(1, pagination.totalPages)}
              </span>

              <button
                type="button"
                onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}
                disabled={page >= pagination.totalPages}
                className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-task-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
              <Trash2 size={22} />
            </div>

            <h2 id="delete-task-title" className="text-lg font-bold text-gray-900">
              Hapus Task?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-500">
              Apakah kamu yakin ingin menghapus task
              <span className="font-semibold text-gray-800">
                {' '}"{deleteTarget.title}"
              </span>
              ? Tindakan ini tidak dapat dibatalkan.
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 transition hover:bg-gray-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="task-modal-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl"
          >
            <div className="sticky top-0 flex items-center justify-between border-b border-gray-100 bg-white px-6 py-4">
              <div>
                <h2 id="task-modal-title" className="text-lg font-bold text-gray-900">
                  {editingTask ? 'Edit Task' : 'Tambah Task Baru'}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Isi detail task dan tentukan freelancer.
                </p>
              </div>

              <button
                onClick={closeModal}
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Judul Task *
                </label>
                <input
                  required
                  value={form.title}
                  onChange={(e) =>
                    setForm({ ...form, title: e.target.value })
                  }
                  placeholder="Contoh: Desain konten Instagram"
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-[#6C2BDA]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Project *
                </label>
                <select
                  required
                  value={form.projectId}
                  onChange={(e) =>
                    setForm({ ...form, projectId: e.target.value })
                  }
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-[#6C2BDA]"
                >
                  <option value="">Pilih project</option>
                  {projects
                    .filter((project) => project.status === 'ACTIVE')
                    .map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name} — {project.client.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Deskripsi
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Detail instruksi task..."
                  className="w-full resize-y rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-[#6C2BDA]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Prioritas
                  </label>
                  <select
                    value={form.priority}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        priority: e.target.value as TaskPriority,
                      })
                    }
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-[#6C2BDA]"
                  >
                    {Object.entries(priorityLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Deadline
                  </label>
                  <input
                    type="datetime-local"
                    value={form.deadline}
                    onChange={(e) =>
                      setForm({ ...form, deadline: e.target.value })
                    }
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-[#6C2BDA]"
                  />
                </div>
              </div>

              {editingTask && (
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as TaskStatus })
                    }
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-[#6C2BDA]"
                  >
                    {Object.entries(statusLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Assign Freelancer
                </label>

                {freelancers.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700">
                    Belum ada freelancer aktif. Tambahkan freelancer terlebih dahulu.
                  </div>
                ) : (
                  <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-gray-200 p-3">
                    {freelancers.map((freelancer) => {
                      const selected = form.freelancerIds.includes(freelancer.id)

                      return (
                        <label
                          key={freelancer.id}
                          className={`flex items-center gap-3 rounded-lg border p-3 transition ${
                            saving ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                          } ${
                            selected
                              ? 'border-purple-300 bg-purple-50'
                              : 'border-transparent hover:bg-gray-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleFreelancer(freelancer.id)}
                            disabled={saving}
                            className="h-4 w-4 accent-[#6C2BDA]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-gray-800">
                              {freelancer.name}
                            </p>
                            <p className="truncate text-xs text-gray-500">
                              {freelancer.email}
                            </p>
                          </div>
                          {selected && (
                            <span className="text-xs font-medium text-purple-600">
                              Dipilih
                            </span>
                          )}
                        </label>
                      )
                    })}
                  </div>
                )}

                <p className="mt-2 text-xs text-gray-400">
                  {form.freelancerIds.length} freelancer dipilih
                </p>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-medium text-gray-600 hover:bg-gray-50"
                >
                  Batal
                </button>

                <button
                  type="submit"
                  disabled={saving || projects.length === 0}
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#6C2BDA] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5820B8] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && <Loader2 size={16} className="animate-spin" />}
                  {saving ? 'Menyimpan...' : editingTask ? 'Simpan Perubahan' : 'Buat Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
