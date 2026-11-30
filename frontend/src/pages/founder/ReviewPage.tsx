import { useCallback, useEffect, useRef, useState } from 'react'
import { getSafeExternalUrl } from '@/lib/safe-url'
import {
  Search,
  ClipboardCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Eye,
  FileText,
  User,
  FolderKanban,
  Loader2,
  X,
  MessageSquare,
  ExternalLink,
  AlertCircle,
} from 'lucide-react'
import {
  getReviews,
  getReviewById,
  approveSubmission,
  rejectSubmission,
  type Submission,
  type SubmissionStatus,
  type ReviewPagination,
  type ReviewStats,
} from '@/services/review.service'

const statusLabels: Record<SubmissionStatus, string> = {
  PENDING: 'Menunggu Review',
  APPROVED: 'Disetujui',
  REJECTED: 'Perlu Revisi',
}

const statusColors: Record<SubmissionStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-700',
  APPROVED: 'bg-green-100 text-green-700',
  REJECTED: 'bg-red-100 text-red-700',
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function ReviewPage() {
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<ReviewPagination>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  })
  const [stats, setStats] = useState<ReviewStats>({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
  })
  const [selectedSubmission, setSelectedSubmission] =
    useState<Submission | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailLoaded, setDetailLoaded] = useState(false)
  const [revisionNotes, setRevisionNotes] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [actionError, setActionError] = useState('')
  const [showApproveDialog, setShowApproveDialog] = useState(false)
  const loadRequestId = useRef(0)
  const detailRequestId = useRef(0)

  const loadReviews = useCallback(async () => {
    const requestId = ++loadRequestId.current
    try {
      const response = await getReviews({
        page,
        limit: 10,
        search: debouncedSearch,
        status: statusFilter === 'ALL' ? '' : statusFilter as SubmissionStatus,
      })

      if (requestId !== loadRequestId.current) return

      const lastPage = Math.max(1, response.pagination.totalPages)
      if (page > lastPage) {
        setPage(lastPage)
        return
      }

      setSubmissions(response.data)
      setError('')
      setPagination(response.pagination)
      setStats(response.stats)
    } catch {
      if (requestId !== loadRequestId.current) return
      setError('Gagal mengambil data review. Silakan coba lagi.')
    } finally {
      if (requestId === loadRequestId.current) setLoading(false)
    }
  }, [page, debouncedSearch, statusFilter])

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
      return loadReviews()
    })
  }, [loadReviews])

  async function openDetail(submission: Submission) {
    const requestId = ++detailRequestId.current
    setSelectedSubmission(submission)
    setDetailLoaded(false)
    setRevisionNotes('')
    setActionError('')
    setDetailLoading(true)

    try {
      const detail = await getReviewById(submission.id)
      if (requestId !== detailRequestId.current) return
      setSelectedSubmission(detail)
      setDetailLoaded(true)
    } catch {
      if (requestId !== detailRequestId.current) return
      setActionError('Gagal mengambil detail submission.')
    } finally {
      if (requestId === detailRequestId.current) setDetailLoading(false)
    }
  }

  function closeDetail() {
    if (actionLoading) return
    detailRequestId.current += 1
    setSelectedSubmission(null)
    setDetailLoaded(false)
    setRevisionNotes('')
    setActionError('')
  }

  function handleApprove() {
    if (!selectedSubmission) return
    setShowApproveDialog(true)
  }

  async function confirmApprove() {
    if (!selectedSubmission) return

    try {
      setActionLoading(true)
      setActionError('')
      await approveSubmission(selectedSubmission.id)
      setShowApproveDialog(false)
      setSelectedSubmission(null)
      await loadReviews()
    } catch {
      setActionError('Gagal menyetujui submission. Silakan coba lagi.')
    } finally {
      setActionLoading(false)
    }
  }

  async function handleReject() {
    if (!selectedSubmission) return

    if (!revisionNotes.trim()) {
      setActionError('Catatan revisi wajib diisi.')
      return
    }

    try {
      setActionLoading(true)
      setActionError('')
      await rejectSubmission(selectedSubmission.id, revisionNotes.trim())
      setSelectedSubmission(null)
      setRevisionNotes('')
      await loadReviews()
    } catch {
      setActionError('Gagal mengirim permintaan revisi. Silakan coba lagi.')
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Review & Revision
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Review hasil pekerjaan freelancer dan berikan keputusan.
        </p>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total Submission</p>
              <p className="mt-2 text-2xl font-bold text-gray-900">
                {stats.total}
              </p>
            </div>
            <div className="rounded-lg bg-blue-100 p-3 text-blue-600">
              <ClipboardCheck size={22} />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Menunggu Review</p>
              <p className="mt-2 text-2xl font-bold text-amber-600">
                {stats.pending}
              </p>
            </div>
            <div className="rounded-lg bg-amber-100 p-3 text-amber-600">
              <Clock size={22} />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Disetujui</p>
              <p className="mt-2 text-2xl font-bold text-green-600">
                {stats.approved}
              </p>
            </div>
            <div className="rounded-lg bg-green-100 p-3 text-green-600">
              <CheckCircle2 size={22} />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Perlu Revisi</p>
              <p className="mt-2 text-2xl font-bold text-red-600">
                {stats.rejected}
              </p>
            </div>
            <div className="rounded-lg bg-red-100 p-3 text-red-600">
              <XCircle size={22} />
            </div>
          </div>
        </div>
      </div>

      {/* Search and Filter */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari task, project, atau freelancer..."
              className="w-full rounded-lg border border-gray-200 py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
            className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-blue-500"
          >
            <option value="ALL">Semua Status</option>
            <option value="PENDING">Menunggu Review</option>
            <option value="APPROVED">Disetujui</option>
            <option value="REJECTED">Perlu Revisi</option>
          </select>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-gray-200 bg-white py-20">
          <Loader2 className="animate-spin text-blue-600" size={28} />
          <span className="ml-3 text-sm text-gray-500">
            Memuat submission...
          </span>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <AlertCircle className="mx-auto mb-2 text-red-500" size={28} />
          <p className="text-sm text-red-600">{error}</p>
          <button
            onClick={() => {
              setLoading(true)
              loadReviews()
            }}
            className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
          >
            Coba Lagi
          </button>
        </div>
      ) : submissions.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white py-16 text-center">
          <ClipboardCheck className="mx-auto mb-3 text-gray-300" size={44} />
          <h3 className="font-semibold text-gray-700">
            Submission tidak ditemukan
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            Belum ada submission yang sesuai dengan pencarian.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {submissions.map((submission) => (
            <div
              key={submission.id}
              className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate font-semibold text-gray-900">
                    {submission.task.title}
                  </h3>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-500">
                    <FolderKanban size={15} />
                    {submission.task.project.name}
                  </p>
                </div>

                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${statusColors[submission.status]}`}
                >
                  {statusLabels[submission.status]}
                </span>
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <User size={16} className="text-gray-400" />
                  <span>{submission.submittedBy.name}</span>
                </div>

                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Clock size={16} className="text-gray-400" />
                  <span>{formatDate(submission.submittedAt)}</span>
                </div>

                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <FileText size={16} className="text-gray-400" />
                  <span>
                    {submission.revisions.length} riwayat revisi
                  </span>
                </div>
              </div>

              {submission.notes && (
                <div className="mt-4 rounded-lg bg-gray-50 p-3">
                  <p className="line-clamp-2 text-sm text-gray-600">
                    {submission.notes}
                  </p>
                </div>
              )}

              <div className="mt-4 flex justify-end">
                <button
                  onClick={() => openDetail(submission)}
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
                >
                  <Eye size={16} />
                  Review Detail
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {!loading && !error && pagination.total > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-gray-500">
            Menampilkan {((pagination.page - 1) * pagination.limit) + 1}
            {' - '}
            {Math.min(pagination.page * pagination.limit, pagination.total)}
            {' dari '}
            {pagination.total} submission
          </p>

          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <button
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Sebelumnya
            </button>

            <span className="text-sm font-medium text-gray-600">
              Halaman {pagination.page} dari {Math.max(1, pagination.totalPages)}
            </span>

            <button
              onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}
              disabled={page >= pagination.totalPages}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-detail-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-white px-6 py-4">
              <div>
                <h2 id="review-detail-title" className="text-lg font-bold text-gray-900">
                  Detail Review
                </h2>
                <p className="text-sm text-gray-500">
                  Periksa submission sebelum memberikan keputusan.
                </p>
              </div>
              <button
                onClick={closeDetail}
                disabled={actionLoading}
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-5 p-6">
              {detailLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="animate-spin text-blue-600" size={28} />
                </div>
              ) : !detailLoaded ? (
                <div className="space-y-4 py-6">
                  <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                    {actionError || 'Detail submission belum berhasil dimuat.'}
                  </p>
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={closeDetail}
                      className="rounded-lg border border-gray-200 px-4 py-2 text-sm"
                    >
                      Tutup
                    </button>
                    <button
                      type="button"
                      onClick={() => void openDetail(selectedSubmission)}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
                    >
                      Coba lagi
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${statusColors[selectedSubmission.status]}`}
                    >
                      {statusLabels[selectedSubmission.status]}
                    </span>
                    <h3 className="mt-3 text-xl font-bold text-gray-900">
                      {selectedSubmission.task.title}
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      Project: {selectedSubmission.task.project.name}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-lg bg-gray-50 p-4">
                      <p className="text-xs text-gray-500">Freelancer</p>
                      <p className="mt-1 font-medium text-gray-900">
                        {selectedSubmission.submittedBy.name}
                      </p>
                      <p className="text-sm text-gray-500">
                        {selectedSubmission.submittedBy.email}
                      </p>
                    </div>

                    <div className="rounded-lg bg-gray-50 p-4">
                      <p className="text-xs text-gray-500">Waktu Submission</p>
                      <p className="mt-1 font-medium text-gray-900">
                        {formatDate(selectedSubmission.submittedAt)}
                      </p>
                    </div>
                  </div>

                  {selectedSubmission.task.description && (
                    <div>
                      <h4 className="mb-2 text-sm font-semibold text-gray-800">
                        Deskripsi Task
                      </h4>
                      <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-600">
                        {selectedSubmission.task.description}
                      </p>
                    </div>
                  )}

                  <div>
                    <h4 className="mb-2 text-sm font-semibold text-gray-800">
                      File Submission
                    </h4>
                    <a
                      href={getSafeExternalUrl(selectedSubmission.fileUrl) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 p-4 text-blue-700 transition hover:bg-blue-100"
                    >
                      <div className="flex items-center gap-3">
                        <FileText size={22} />
                        <div>
                          <p className="text-sm font-medium">
                            Buka File Submission
                          </p>
                          <p className="text-xs text-blue-500">
                            Lihat hasil pekerjaan freelancer
                          </p>
                        </div>
                      </div>
                      <ExternalLink size={18} />
                    </a>
                  </div>

                  {selectedSubmission.notes && (
                    <div>
                      <h4 className="mb-2 text-sm font-semibold text-gray-800">
                        Catatan Freelancer
                      </h4>
                      <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-600">
                        {selectedSubmission.notes}
                      </p>
                    </div>
                  )}

                  {/* Revision History */}
                  <div>
                    <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-800">
                      <MessageSquare size={16} />
                      Riwayat Revisi ({selectedSubmission.revisions.length})
                    </h4>

                    {selectedSubmission.revisions.length === 0 ? (
                      <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-500">
                        Belum ada riwayat revisi.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {selectedSubmission.revisions.map((revision) => (
                          <div
                            key={revision.id}
                            className="rounded-lg border border-gray-200 p-4"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-medium text-gray-800">
                                {revision.reviewer.name}
                              </p>
                              <p className="text-xs text-gray-400">
                                {formatDate(revision.createdAt)}
                              </p>
                            </div>
                            <p className="mt-2 text-sm text-gray-600">
                              {revision.notes}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Revision Input */}
                  {selectedSubmission.status === 'PENDING' && (
                    <div>
                      <label className="mb-2 block text-sm font-semibold text-gray-800">
                        Catatan Revisi
                        <span className="ml-1 text-red-500">*</span>
                      </label>
                      <textarea
                        value={revisionNotes}
                        onChange={(e) => {
                          setRevisionNotes(e.target.value)
                          setActionError('')
                        }}
                        rows={4}
                        placeholder="Tuliskan hal yang perlu diperbaiki freelancer..."
                        className="w-full rounded-lg border border-gray-200 p-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                      <p className="mt-1 text-xs text-gray-400">
                        Catatan wajib diisi jika meminta revisi.
                      </p>
                    </div>
                  )}

                  {actionError && (
                    <div className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-600">
                      <AlertCircle size={16} />
                      {actionError}
                    </div>
                  )}

                  {/* Actions */}
                  {selectedSubmission.status === 'PENDING' && (
                    <div className="flex flex-col-reverse gap-3 border-t border-gray-200 pt-4 sm:flex-row sm:justify-end">
                      <button
                        onClick={handleReject}
                        disabled={actionLoading}
                        className="flex items-center justify-center gap-2 rounded-lg border border-red-200 px-4 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                      >
                        {actionLoading ? (
                          <Loader2 size={16} className="animate-spin" />
                        ) : (
                          <XCircle size={16} />
                        )}
                        Minta Revisi
                      </button>

                      <button
                        onClick={handleApprove}
                        disabled={actionLoading}
                        className="flex items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-green-700 disabled:opacity-50"
                      >
                        {actionLoading ? (
                          <Loader2 size={16} className="animate-spin" />
                        ) : (
                          <CheckCircle2 size={16} />
                        )}
                        Approve Submission
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {showApproveDialog && selectedSubmission && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="approve-submission-title"
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="p-6 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-green-100">
                <CheckCircle2 size={28} className="text-green-600" />
              </div>

              <h3 id="approve-submission-title" className="text-lg font-bold text-gray-900">
                Approve Submission?
              </h3>

              <p className="mt-2 text-sm leading-relaxed text-gray-500">
                Kamu yakin ingin menyetujui submission dari{' '}
                <span className="font-semibold text-gray-700">
                  {selectedSubmission.submittedBy.name}
                </span>{' '}
                untuk task{' '}
                <span className="font-semibold text-gray-700">
                  {selectedSubmission.task.title}
                </span>
                ? Task akan otomatis ditandai sebagai Completed.
              </p>
            </div>

            <div className="flex gap-3 border-t border-gray-100 bg-gray-50 p-4">
              <button
                onClick={() => setShowApproveDialog(false)}
                disabled={actionLoading}
                className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-100 disabled:opacity-50"
              >
                Batal
              </button>

              <button
                onClick={confirmApprove}
                disabled={actionLoading}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-700 disabled:opacity-50"
              >
                {actionLoading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={16} />
                )}
                {actionLoading ? 'Memproses...' : 'Ya, Approve'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
