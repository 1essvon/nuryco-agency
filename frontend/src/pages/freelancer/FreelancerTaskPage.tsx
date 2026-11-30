import { useEffect, useRef, useState, type FormEvent } from 'react'
import axios from 'axios'
import { getSafeExternalUrl } from '@/lib/safe-url'
import {
  Search,
  ClipboardList,
  Clock,
  CheckCircle2,
  AlertCircle,
  CalendarDays,
  FolderKanban,
  ExternalLink,
  Send,
  X,
  Loader2,
  FileText,
  RefreshCw,
} from 'lucide-react'
import {
  freelancerPortalService,
  type FreelancerPortalTask,
  type FreelancerPortalSubmission,
} from '@/services/freelancer-portal.service'

const statusLabels: Record<string, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  REVIEW: 'Review',
  REVISION: 'Revision',
  COMPLETED: 'Completed',
  PENDING: 'Pending Review',
  APPROVED: 'Approved',
  REJECTED: 'Revision Requested',
}

const statusColors: Record<string, string> = {
  TODO: 'bg-gray-100 text-gray-600',
  IN_PROGRESS: 'bg-blue-100 text-blue-700',
  REVIEW: 'bg-amber-100 text-amber-700',
  REVISION: 'bg-red-100 text-red-700',
  COMPLETED: 'bg-green-100 text-green-700',
  PENDING: 'bg-amber-100 text-amber-700',
  APPROVED: 'bg-green-100 text-green-700',
  REJECTED: 'bg-red-100 text-red-700',
}

const priorityLabels: Record<string, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
}

const priorityColors: Record<string, string> = {
  LOW: 'bg-gray-100 text-gray-600',
  MEDIUM: 'bg-blue-100 text-blue-700',
  HIGH: 'bg-orange-100 text-orange-700',
  URGENT: 'bg-red-100 text-red-700',
}

function formatDate(date: string | null) {
  if (!date) return '-'

  return new Date(date).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function getLatestSubmission(task: FreelancerPortalTask) {
  return task.submissions?.[0] ?? null
}

export default function FreelancerTaskPage() {
  const [tasks, setTasks] = useState<FreelancerPortalTask[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [selectedTask, setSelectedTask] = useState<FreelancerPortalTask | null>(null)

  const [submissionUrl, setSubmissionUrl] = useState('')
  const [submissionNotes, setSubmissionNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submissionError, setSubmissionError] = useState('')
  const [submissionSuccess, setSubmissionSuccess] = useState('')
  const loadRequestId = useRef(0)

  async function loadTasks(): Promise<boolean> {
    const requestId = ++loadRequestId.current
    try {
      const data = await freelancerPortalService.getTasks()
      if (requestId !== loadRequestId.current) return false
      setTasks(data)
      setError('')
      return true
    } catch (err: unknown) {
      if (requestId !== loadRequestId.current) return false
      setError(
        axios.isAxiosError<{ message?: string }>(err)
          ? err.response?.data?.message || 'Gagal mengambil daftar task'
          : 'Gagal mengambil daftar task',
      )
      return false
    } finally {
      if (requestId === loadRequestId.current) setLoading(false)
    }
  }

  useEffect(() => {
    void Promise.resolve().then(() => loadTasks())
  }, [])

  const filteredTasks = tasks.filter((task) => {
    const matchesSearch =
      task.title.toLowerCase().includes(search.toLowerCase()) ||
      task.project.name.toLowerCase().includes(search.toLowerCase()) ||
      task.project.client.name.toLowerCase().includes(search.toLowerCase())

    const matchesStatus =
      statusFilter === 'ALL' || task.status === statusFilter

    return matchesSearch && matchesStatus
  })

  const totalTasks = tasks.length
  const activeTasks = tasks.filter(
    (task) => task.status === 'IN_PROGRESS' || task.status === 'TODO',
  ).length
  const revisionTasks = tasks.filter((task) => task.status === 'REVISION').length
  const completedTasks = tasks.filter(
    (task) => task.status === 'COMPLETED',
  ).length

  function openTask(task: FreelancerPortalTask) {
    setSelectedTask(task)
    setSubmissionUrl('')
    setSubmissionNotes('')
    setSubmissionError('')
    setSubmissionSuccess('')
  }

  function closeModal() {
    setSelectedTask(null)
    setSubmissionUrl('')
    setSubmissionNotes('')
    setSubmissionError('')
    setSubmissionSuccess('')
  }

  async function handleSubmission(e: FormEvent) {
    e.preventDefault()

    if (!selectedTask) return

    if (!submissionUrl.trim()) {
      setSubmissionError('Link hasil pekerjaan wajib diisi')
      return
    }

    try {
      setSubmitting(true)
      setSubmissionError('')
      setSubmissionSuccess('')

      await freelancerPortalService.createSubmission(selectedTask.id, {
        fileUrl: submissionUrl.trim(),
        notes: submissionNotes.trim() || undefined,
      })

      setSubmissionSuccess('Submission berhasil dikirim!')
      setSubmissionUrl('')
      setSubmissionNotes('')
    } catch (err: unknown) {
      setSubmissionError(
        axios.isAxiosError<{ message?: string }>(err)
          ? err.response?.data?.message || 'Gagal mengirim submission'
          : 'Gagal mengirim submission',
      )
      return
    } finally {
      setSubmitting(false)
    }

    const tasksRefreshed = await loadTasks()

    if (!tasksRefreshed) {
      setSubmissionError(
        'Submission berhasil dikirim, tetapi daftar task gagal diperbarui. Muat ulang untuk melihat status terbaru.',
      )
      return
    }

    try {
      const refreshedTask = await freelancerPortalService.getTaskById(
        selectedTask.id,
      )
      setSelectedTask(refreshedTask)
    } catch {
      setSubmissionError(
        'Submission berhasil dikirim, tetapi detail task gagal diperbarui. Muat ulang untuk melihat status terbaru.',
      )
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Task Saya</h1>
          <p className="mt-1 text-sm text-gray-500">
            Kelola tugas dan kirim hasil pekerjaan Anda.
          </p>
        </div>

        <button
          onClick={() => {
            setLoading(true)
            void loadTasks()
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle className="h-5 w-5 shrink-0" />
          {error}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Task"
          value={totalTasks}
          icon={<ClipboardList className="h-5 w-5" />}
          color="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          label="Task Aktif"
          value={activeTasks}
          icon={<Clock className="h-5 w-5" />}
          color="bg-blue-50 text-blue-600"
        />
        <StatCard
          label="Perlu Revisi"
          value={revisionTasks}
          icon={<AlertCircle className="h-5 w-5" />}
          color="bg-red-50 text-red-600"
        />
        <StatCard
          label="Selesai"
          value={completedTasks}
          icon={<CheckCircle2 className="h-5 w-5" />}
          color="bg-green-50 text-green-600"
        />
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari task, project, atau client..."
              className="w-full rounded-lg border border-gray-200 py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-indigo-400"
          >
            <option value="ALL">Semua Status</option>
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="REVIEW">Review</option>
            <option value="REVISION">Revision</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>
      </div>

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white py-16 text-center">
          <ClipboardList className="mx-auto h-12 w-12 text-gray-300" />
          <h3 className="mt-4 font-semibold text-gray-900">
            {tasks.length === 0 ? 'Belum ada task' : 'Task tidak ditemukan'}
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            {tasks.length === 0
              ? 'Task yang diberikan kepada Anda akan muncul di sini.'
              : 'Coba ubah pencarian atau filter status.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filteredTasks.map((task) => {
            const latestSubmission = getLatestSubmission(task)

            return (
              <div
                key={task.id}
                className="rounded-xl border border-gray-200 bg-white p-5 transition hover:border-indigo-200 hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-gray-900">
                      {task.title}
                    </h3>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-500">
                      <FolderKanban className="h-4 w-4 shrink-0" />
                      {task.project.name}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                      statusColors[task.status] || 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {statusLabels[task.status] || task.status}
                  </span>
                </div>

                {task.description && (
                  <p className="mt-3 line-clamp-2 text-sm text-gray-600">
                    {task.description}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      priorityColors[task.priority] || 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {priorityLabels[task.priority] || task.priority}
                  </span>

                  <span className="flex items-center gap-1 rounded-full bg-gray-50 px-2.5 py-1 text-xs text-gray-600">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {formatDate(task.deadline)}
                  </span>
                </div>

                <div className="mt-4 border-t border-gray-100 pt-4">
                  {latestSubmission && (
                    <div className="mb-3 flex items-center gap-2 text-xs text-gray-500">
                      <FileText className="h-4 w-4" />
                      Submission terakhir:
                      <span
                        className={`rounded-full px-2 py-0.5 font-medium ${
                          statusColors[latestSubmission.status]
                        }`}
                      >
                        {statusLabels[latestSubmission.status]}
                      </span>
                    </div>
                  )}

                  <button
                    onClick={() => openTask(task)}
                    className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700"
                  >
                    Lihat Detail & Submission
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Task Detail Modal */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="freelancer-task-title"
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
          >
            <div className="flex items-start justify-between border-b border-gray-200 p-5">
              <div>
                <h2 id="freelancer-task-title" className="text-lg font-bold text-gray-900">
                  {selectedTask.title}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {selectedTask.project.name} · {selectedTask.project.client.name}
                </p>
              </div>

              <button
                onClick={closeModal}
                className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5">
              <div className="flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    statusColors[selectedTask.status]
                  }`}
                >
                  {statusLabels[selectedTask.status]}
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    priorityColors[selectedTask.priority]
                  }`}
                >
                  {priorityLabels[selectedTask.priority]}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">Deadline</p>
                  <p className="mt-1 text-sm font-medium text-gray-900">
                    {formatDate(selectedTask.deadline)}
                  </p>
                </div>
                <div className="rounded-lg bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">Client</p>
                  <p className="mt-1 text-sm font-medium text-gray-900">
                    {selectedTask.project.client.name}
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <h3 className="text-sm font-semibold text-gray-900">
                  Deskripsi Task
                </h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-600">
                  {selectedTask.description || 'Tidak ada deskripsi.'}
                </p>
              </div>

              {/* Task Assets */}
              {selectedTask.assets.length > 0 && (
                <div className="mt-5">
                  <h3 className="text-sm font-semibold text-gray-900">
                    File Pendukung
                  </h3>
                  <div className="mt-2 space-y-2">
                    {selectedTask.assets.map((asset) => (
                      <a
                        key={asset.id}
                        href={getSafeExternalUrl(asset.fileUrl) ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between rounded-lg border border-gray-200 p-3 text-sm text-indigo-600 transition hover:bg-indigo-50"
                      >
                        <span className="truncate">{asset.name}</span>
                        <ExternalLink className="ml-2 h-4 w-4 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Submission History */}
              <div className="mt-6">
                <h3 className="text-sm font-semibold text-gray-900">
                  Riwayat Submission
                </h3>

                {selectedTask.submissions.length === 0 ? (
                  <p className="mt-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-500">
                    Belum ada submission.
                  </p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {selectedTask.submissions.map((submission) => (
                      <SubmissionHistory
                        key={submission.id}
                        submission={submission}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Submission Form */}
              {selectedTask.status !== 'COMPLETED' &&
                getLatestSubmission(selectedTask)?.status !== 'PENDING' && (
                  <form
                    onSubmit={handleSubmission}
                    className="mt-6 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4"
                  >
                    <h3 className="text-sm font-semibold text-gray-900">
                      {getLatestSubmission(selectedTask)?.status === 'REJECTED'
                        ? 'Kirim Hasil Revisi'
                        : 'Kirim Hasil Pekerjaan'}
                    </h3>

                    <p className="mt-1 text-xs text-gray-500">
                      Masukkan link hasil pekerjaan (Google Drive, Dropbox, atau link lainnya).
                    </p>

                    {submissionError && (
                      <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                        {submissionError}
                      </div>
                    )}

                    {submissionSuccess && (
                      <div className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-700">
                        {submissionSuccess}
                      </div>
                    )}

                    <div className="mt-3">
                      <label className="mb-1 block text-xs font-medium text-gray-700">
                        Link Hasil Pekerjaan *
                      </label>
                      <input
                        type="url"
                        value={submissionUrl}
                        onChange={(e) => setSubmissionUrl(e.target.value)}
                        placeholder="https://drive.google.com/..."
                        required
                        className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                      />
                    </div>

                    <div className="mt-3">
                      <label className="mb-1 block text-xs font-medium text-gray-700">
                        Catatan
                      </label>
                      <textarea
                        value={submissionNotes}
                        onChange={(e) => setSubmissionNotes(e.target.value)}
                        rows={3}
                        placeholder="Tambahkan catatan untuk reviewer..."
                        className="w-full resize-none rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Mengirim...
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          Kirim Submission
                        </>
                      )}
                    </button>
                  </form>
                )}

              {getLatestSubmission(selectedTask)?.status === 'PENDING' && (
                <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
                  Submission Anda sedang menunggu review Founder/Management.
                </div>
              )}

              {selectedTask.status === 'COMPLETED' && (
                <div className="mt-6 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
                  Task ini telah selesai dan disetujui.
                </div>
              )}
            </div>

            <div className="border-t border-gray-200 p-4">
              <button
                onClick={closeModal}
                className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function StatCard({
  label,
  value,
  icon,
  color,
}: {
  label: string
  value: number
  icon: React.ReactNode
  color: string
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">{label}</p>
          <p className="mt-2 text-2xl font-bold text-gray-900">{value}</p>
        </div>
        <div className={`rounded-xl p-3 ${color}`}>{icon}</div>
      </div>
    </div>
  )
}

function SubmissionHistory({
  submission,
}: {
  submission: FreelancerPortalSubmission
}) {
  return (
    <div className="rounded-lg border border-gray-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
            statusColors[submission.status]
          }`}
        >
          {statusLabels[submission.status]}
        </span>
        <span className="text-xs text-gray-500">
          {formatDate(submission.submittedAt)}
        </span>
      </div>

      <a
        href={getSafeExternalUrl(submission.fileUrl) ?? undefined}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-flex items-center gap-1 text-sm text-indigo-600 hover:underline"
      >
        Lihat hasil pekerjaan
        <ExternalLink className="h-3.5 w-3.5" />
      </a>

      {submission.notes && (
        <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">
          {submission.notes}
        </p>
      )}

      {submission.revisions.length > 0 && (
        <div className="mt-3 border-t border-gray-100 pt-3">
          <p className="mb-2 text-xs font-semibold text-red-600">
            Catatan Revisi
          </p>
          {submission.revisions.map((revision) => (
            <div key={revision.id} className="mb-2 rounded-md bg-red-50 p-2.5">
              <p className="whitespace-pre-wrap text-sm text-red-700">
                {revision.notes}
              </p>
              <p className="mt-1 text-xs text-red-500">
                {revision.reviewer.name} · {formatDate(revision.createdAt)}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
