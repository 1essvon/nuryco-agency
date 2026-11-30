
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  Plus,
  Search,
  FileText,
  FolderKanban,
  Loader2,
  AlertCircle,
  X,
  Eye,
  Trash2,
  CalendarDays,
  User,
  FolderOpen,
} from 'lucide-react'
import {
  getBriefs,
  getProjects,
  createBrief,
  deleteBrief,
  type Brief,
  type BriefProject,
} from '@/services/brief.service'

export default function ContentPage() {
  const [briefs, setBriefs] = useState<Brief[]>([])
  const [projects, setProjects] = useState<BriefProject[]>([])
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 })
  const [stats, setStats] = useState({ total: 0, projects: 0 })
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [modalError, setModalError] = useState('')
  const [isLoadingProjects, setIsLoadingProjects] = useState(false)

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [projectId, setProjectId] = useState('')

  const [selectedBrief, setSelectedBrief] = useState<Brief | null>(null)
  const [briefToDelete, setBriefToDelete] = useState<Brief | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const loadRequestId = useRef(0)

  const loadBriefs = useCallback(async () => {
    const requestId = ++loadRequestId.current

    try {
      const data = await getBriefs({ page, limit: 10, search: debouncedSearch })
      if (requestId !== loadRequestId.current) return

      setBriefs(data.data)
      setError('')
      setPagination(data.pagination)
      setStats(data.stats)
      if (page > Math.max(1, data.pagination.totalPages)) {
        setPage(Math.max(1, data.pagination.totalPages))
        return
      }
    } catch {
      if (requestId !== loadRequestId.current) return
      setError('Gagal memuat data brief. Silakan coba kembali.')
    } finally {
      if (requestId === loadRequestId.current) setIsLoading(false)
    }
  }, [page, debouncedSearch])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    void Promise.resolve().then(() => {
      setIsLoading(true)
      return loadBriefs()
    })
  }, [loadBriefs])

  async function handleOpenModal() {
    setIsModalOpen(true)
    setModalError('')
    setIsLoadingProjects(true)

    try {
      const data = await getProjects()
      setProjects(data)

      if (data.length > 0) {
        setProjectId(data[0].id)
      } else {
        setProjectId('')
      }
    } catch {
      setModalError('Gagal memuat daftar project.')
    } finally {
      setIsLoadingProjects(false)
    }
  }

  function handleCloseModal() {
    if (isSaving) return

    setIsModalOpen(false)
    setTitle('')
    setContent('')
    setProjectId('')
    setModalError('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setModalError('')

    if (!title.trim() || !content.trim() || !projectId) {
      setModalError('Semua field wajib diisi.')
      return
    }

    setIsSaving(true)

    try {
      await createBrief({
        title: title.trim(),
        content: content.trim(),
        projectId,
      })

      setPage(1)
      if (page === 1) await loadBriefs()
      setIsModalOpen(false)
      setTitle('')
      setContent('')
      setProjectId('')
    } catch (err) {
      const error = err as {
        response?: {
          data?: {
            message?: string
          }
        }
      }

      setModalError(
        error.response?.data?.message ||
          'Gagal membuat brief. Silakan coba kembali.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDeleteBrief() {
    if (!briefToDelete) return

    setIsDeleting(true)
    setDeleteError('')

    try {
      await deleteBrief(briefToDelete.id)

      await loadBriefs()

      if (selectedBrief?.id === briefToDelete.id) {
        setSelectedBrief(null)
      }

      setBriefToDelete(null)
    } catch (err) {
      const error = err as {
        response?: {
          data?: {
            message?: string
          }
        }
      }

      setDeleteError(
        error.response?.data?.message ||
          'Gagal menghapus brief. Silakan coba kembali.',
      )
    } finally {
      setIsDeleting(false)
    }
  }



  return (
    <div className="space-y-6 font-[Montserrat,sans-serif]">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
            Konten dan Brief
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Kelola brief dan kebutuhan konten untuk setiap project.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenModal}
          className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#6C2BDA] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#5B21B6]"
        >
          <Plus size={18} />
          Tambah Brief
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F3EEFD] text-[#6C2BDA]">
              <FileText size={21} />
            </div>
            <div>
              <p className="text-sm text-[#64748B]">Total Brief</p>
              <p className="mt-1 text-2xl font-bold text-[#1E293B]">
                {stats.total}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F3FF] text-[#2563EB]">
              <FolderKanban size={21} />
            </div>
            <div>
              <p className="text-sm text-[#64748B]">Project dengan Brief</p>
              <p className="mt-1 text-2xl font-bold text-[#1E293B]">
                {stats.projects}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
        <div className="relative">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"
          />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari judul brief, isi, atau project..."
            className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white pl-10 pr-4 text-sm text-[#1E293B] outline-none transition-colors placeholder:text-[#94A3B8] focus:border-[#6C2BDA] focus:ring-2 focus:ring-[#6C2BDA]/10"
          />
        </div>
      </div>

      {/* Brief List */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white">
        <div className="border-b border-[#E5E7EB] px-5 py-4">
          <h2 className="text-base font-semibold text-[#1E293B]">
            Daftar Brief
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            {pagination.total} brief ditemukan
          </p>
        </div>

        {isLoading ? (
          <div className="flex min-h-[240px] items-center justify-center">
            <div className="flex items-center gap-2 text-sm text-[#64748B]">
              <Loader2 size={18} className="animate-spin" />
              Memuat brief...
            </div>
          </div>
        ) : error ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 px-5 text-center">
            <AlertCircle size={28} className="text-[#DC2626]" />
            <p className="text-sm text-[#64748B]">{error}</p>
            <button
              type="button"
              onClick={() => {
                setIsLoading(true)
                void loadBriefs()
              }}
              className="rounded-lg bg-[#F3EEFD] px-4 py-2 text-sm font-semibold text-[#6C2BDA] hover:bg-[#E7DEFE]"
            >
              Coba Lagi
            </button>
          </div>
        ) : briefs.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 px-5 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F3EEFD] text-[#6C2BDA]">
              <FileText size={26} />
            </div>
            <p className="text-sm font-semibold text-[#1E293B]">
              {search ? 'Brief tidak ditemukan' : 'Belum ada brief'}
            </p>
            <p className="max-w-sm text-xs leading-5 text-[#64748B]">
              {search
                ? 'Coba gunakan kata kunci pencarian lainnya.'
                : 'Brief yang dibuat akan ditampilkan di sini.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {briefs.map((brief) => (
              <article
                key={brief.id}
                className="flex flex-col gap-3 px-5 py-5 transition-colors hover:bg-[#FAF9FC] sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="flex min-w-0 gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFD] text-[#6C2BDA]">
                    <FileText size={19} />
                  </div>

                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#1E293B]">
                      {brief.title}
                    </h3>

                    <p className="mt-1 line-clamp-2 text-sm leading-5 text-[#64748B]">
                      {brief.content}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[#F1F5F9] px-2.5 py-1 text-xs font-medium text-[#475569]">
                        {brief.project?.name || 'Project tidak diketahui'}
                      </span>

                      <span className="text-xs text-[#94A3B8]">
                        {new Date(brief.createdAt).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Brief Actions */}
                <div className="flex shrink-0 items-center gap-2 sm:ml-4">
                  <button
                    type="button"
                    onClick={() => setSelectedBrief(brief)}
                    className="flex h-9 items-center justify-center gap-2 rounded-lg border border-[#E5E7EB] px-3 text-xs font-semibold text-[#475569] transition-colors hover:border-[#6C2BDA] hover:bg-[#F3EEFD] hover:text-[#6C2BDA]"
                  >
                    <Eye size={15} />
                    Detail
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setBriefToDelete(brief)
                      setDeleteError('')
                    }}
                    className="flex h-9 items-center justify-center gap-2 rounded-lg border border-[#FECACA] px-3 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-[#FEF2F2]"
                  >
                    <Trash2 size={15} />
                    Hapus
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
        {!isLoading && !error && pagination.total > 0 && (
          <div className="flex flex-col gap-3 border-t border-[#E5E7EB] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[#64748B]">
              Menampilkan {(page - 1) * pagination.limit + 1}–{Math.min(page * pagination.limit, pagination.total)} dari {pagination.total} brief
            </p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs font-semibold text-[#475569] disabled:cursor-not-allowed disabled:opacity-40">
                Sebelumnya
              </button>
              <span className="text-xs text-[#64748B]">Halaman {page} dari {pagination.totalPages}</span>
              <button type="button" onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))} disabled={page >= pagination.totalPages} className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs font-semibold text-[#475569] disabled:cursor-not-allowed disabled:opacity-40">
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Brief Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              handleCloseModal()
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-brief-title"
            className="w-full max-w-[520px] overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-6 py-5">
              <div>
                <h2 id="add-brief-title" className="text-lg font-bold text-[#1E293B]">
                  Tambah Brief
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  Isi informasi brief untuk project.
                </p>
              </div>

              <button
                type="button"
                onClick={handleCloseModal}
                disabled={isSaving}
                aria-label="Tutup modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9] disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              {/* Title */}
              <div>
                <label
                  htmlFor="brief-title"
                  className="mb-2 block text-sm font-semibold text-[#1E293B]"
                >
                  Judul Brief <span className="text-[#DC2626]">*</span>
                </label>

                <input
                  id="brief-title"
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Masukkan judul brief"
                  maxLength={150}
                  required
                  disabled={isSaving}
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] px-4 text-sm text-[#1E293B] outline-none placeholder:text-[#94A3B8] focus:border-[#6C2BDA] focus:ring-2 focus:ring-[#6C2BDA]/10 disabled:bg-[#F8FAFC]"
                />
              </div>

              {/* Project */}
              <div>
                <label
                  htmlFor="brief-project"
                  className="mb-2 block text-sm font-semibold text-[#1E293B]"
                >
                  Project <span className="text-[#DC2626]">*</span>
                </label>

                {isLoadingProjects ? (
                  <div className="flex h-11 items-center gap-2 rounded-xl border border-[#E5E7EB] px-4 text-sm text-[#64748B]">
                    <Loader2 size={16} className="animate-spin" />
                    Memuat project...
                  </div>
                ) : (
                  <select
                    id="brief-project"
                    value={projectId}
                    onChange={(event) => setProjectId(event.target.value)}
                    required
                    disabled={isSaving || projects.length === 0}
                    className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm text-[#1E293B] outline-none focus:border-[#6C2BDA] focus:ring-2 focus:ring-[#6C2BDA]/10 disabled:bg-[#F8FAFC]"
                  >
                    <option value="">Pilih project</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                        {project.branch?.name
                          ? ` — ${project.branch.name}`
                          : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Content */}
              <div>
                <label
                  htmlFor="brief-content"
                  className="mb-2 block text-sm font-semibold text-[#1E293B]"
                >
                  Isi Brief <span className="text-[#DC2626]">*</span>
                </label>

                <textarea
                  id="brief-content"
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  placeholder="Jelaskan kebutuhan, tujuan, arahan, dan detail konten..."
                  rows={5}
                  required
                  disabled={isSaving}
                  className="w-full resize-y rounded-xl border border-[#E5E7EB] px-4 py-3 text-sm leading-6 text-[#1E293B] outline-none placeholder:text-[#94A3B8] focus:border-[#6C2BDA] focus:ring-2 focus:ring-[#6C2BDA]/10 disabled:bg-[#F8FAFC]"
                />
              </div>

              {/* Error */}
              {modalError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
                >
                  <AlertCircle size={18} className="mt-0.5 shrink-0" />
                  <p>{modalError}</p>
                </div>
              )}

              {projects.length === 0 && !isLoadingProjects && (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-sm text-[#92400E]">
                  Belum ada project. Buat project terlebih dahulu sebelum
                  menambahkan brief.
                </div>
              )}

              {/* Modal Actions */}
              <div className="flex justify-end gap-3 border-t border-[#E5E7EB] pt-4">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={isSaving}
                  className="h-10 rounded-xl border border-[#E5E7EB] px-5 text-sm font-semibold text-[#64748B] transition-colors hover:bg-[#F8FAFC] disabled:opacity-50"
                >
                  Batal
                </button>

                <button
                  type="submit"
                  disabled={isSaving || isLoadingProjects || projects.length === 0}
                  className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#6C2BDA] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#5B21B6] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSaving ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    'Simpan Brief'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Brief Modal */}
      {selectedBrief && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedBrief(null)
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="brief-detail-title"
            className="w-full max-w-[600px] overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-6 py-5">
              <div>
                <h2 id="brief-detail-title" className="text-lg font-bold text-[#1E293B]">
                  Detail Brief
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  Informasi lengkap brief.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedBrief(null)}
                aria-label="Tutup detail"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">
              <div>
                <p className="text-xs font-medium text-[#94A3B8]">
                  JUDUL BRIEF
                </p>
                <h3 className="mt-2 text-xl font-bold text-[#1E293B]">
                  {selectedBrief.title}
                </h3>
              </div>

              <div className="rounded-xl border border-[#E5E7EB] bg-[#FAF9FC] p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#475569]">
                  <FileText size={17} />
                  Isi Brief
                </div>
                <p className="whitespace-pre-wrap text-sm leading-7 text-[#64748B]">
                  {selectedBrief.content}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E5E7EB] p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#94A3B8]">
                    <FolderOpen size={15} />
                    PROJECT
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#1E293B]">
                    {selectedBrief.project?.name || 'Project tidak diketahui'}
                  </p>
                  {selectedBrief.project?.client?.name && (
                    <p className="mt-1 text-xs text-[#64748B]">
                      Klien: {selectedBrief.project.client.name}
                    </p>
                  )}
                  {selectedBrief.project?.branch?.name && (
                    <p className="mt-1 text-xs text-[#64748B]">
                      Cabang: {selectedBrief.project.branch.name}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#E5E7EB] p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#94A3B8]">
                    <User size={15} />
                    DIBUAT OLEH
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#1E293B]">
                    {selectedBrief.createdBy?.name || 'Tidak diketahui'}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#94A3B8]">
                    <CalendarDays size={15} />
                    TANGGAL DIBUAT
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#1E293B]">
                    {new Date(selectedBrief.createdAt).toLocaleDateString(
                      'id-ID',
                      {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      },
                    )}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#94A3B8]">
                    <CalendarDays size={15} />
                    TERAKHIR DIPERBARUI
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#1E293B]">
                    {new Date(selectedBrief.updatedAt).toLocaleDateString(
                      'id-ID',
                      {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      },
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-[#E5E7EB] px-6 py-4">
              <button
                type="button"
                onClick={() => setSelectedBrief(null)}
                className="h-10 rounded-xl bg-[#6C2BDA] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#5B21B6]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {briefToDelete && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-brief-title"
            className="w-full max-w-[420px] overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-6 py-5">
              <h2 id="delete-brief-title" className="text-lg font-bold text-[#1E293B]">
                Hapus Brief
              </h2>
              <button
                type="button"
                onClick={() => {
                  if (!isDeleting) {
                    setBriefToDelete(null)
                    setDeleteError('')
                  }
                }}
                disabled={isDeleting}
                aria-label="Tutup konfirmasi"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9] disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#DC2626]">
                <Trash2 size={22} />
              </div>

              <p className="text-sm leading-6 text-[#64748B]">
                Apakah kamu yakin ingin menghapus brief{' '}
                <span className="font-semibold text-[#1E293B]">
                  "{briefToDelete.title}"
                </span>
                ? Tindakan ini tidak dapat dibatalkan.
              </p>

              {deleteError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
                >
                  <AlertCircle size={18} className="mt-0.5 shrink-0" />
                  <p>{deleteError}</p>
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-[#E5E7EB] pt-4">
                <button
                  type="button"
                  onClick={() => {
                    if (!isDeleting) {
                      setBriefToDelete(null)
                      setDeleteError('')
                    }
                  }}
                  disabled={isDeleting}
                  className="h-10 rounded-xl border border-[#E5E7EB] px-5 text-sm font-semibold text-[#64748B] transition-colors hover:bg-[#F8FAFC] disabled:opacity-50"
                >
                  Batal
                </button>

                <button
                  type="button"
                  onClick={handleDeleteBrief}
                  disabled={isDeleting}
                  className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Menghapus...
                    </>
                  ) : (
                    <>
                      <Trash2 size={16} />
                      Hapus Brief
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
