import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import {
  Users,
  UserPlus,
  RefreshCw,
  Search,
  Pencil,
  Power,
  X,
  BriefcaseBusiness,
  FileCheck2,
} from 'lucide-react'
import {
  getFreelancers,
  createFreelancer,
  updateFreelancer,
  toggleFreelancerStatus,
  type Freelancer,
} from '@/services/freelancer.service'

export default function FreelancerPage() {
  const [freelancers, setFreelancers] = useState<Freelancer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  })
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    assignments: 0,
  })
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Freelancer | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
  })
  const loadRequestId = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)

    return () => clearTimeout(timer)
  }, [search])

  const loadFreelancers = useCallback(async () => {
    const requestId = ++loadRequestId.current

    try {
      const response = await getFreelancers({
        page,
        limit: 10,
        search: debouncedSearch,
      })

      if (requestId !== loadRequestId.current) return

      setFreelancers(response.data)
      setError('')
      setPagination(response.pagination)
      setStats(response.stats)

      if (response.pagination.totalPages > 0 &&
          page > response.pagination.totalPages) {
        setPage(response.pagination.totalPages)
      }
    } catch (err) {
      if (requestId !== loadRequestId.current) return
      console.error('Load freelancers error:', err)
      setError('Gagal memuat data freelancer.')
    } finally {
      if (requestId === loadRequestId.current) setLoading(false)
    }
  }, [page, debouncedSearch])

  useEffect(() => {
    void Promise.resolve().then(() => {
      setLoading(true)
      return loadFreelancers()
    })
  }, [loadFreelancers])

  const activeCount = stats.active
  const inactiveCount = stats.inactive
  const assignmentCount = stats.assignments

  function openCreateModal() {
    setEditing(null)
    setForm({ name: '', email: '', password: '' })
    setFormError('')
    setShowModal(true)
  }

  function openEditModal(freelancer: Freelancer) {
    setEditing(freelancer)
    setForm({
      name: freelancer.name,
      email: freelancer.email,
      password: '',
    })
    setFormError('')
    setShowModal(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setFormError('')

    try {
      if (editing) {
        await updateFreelancer(editing.id, {
          name: form.name.trim(),
          email: form.email.trim(),
        })
      } else {
        await createFreelancer({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
        })
      }

      setShowModal(false)
      await loadFreelancers()
    } catch (err: unknown) {
      setFormError(
        axios.isAxiosError<{ message?: string }>(err)
          ? err.response?.data?.message || 'Gagal menyimpan freelancer.'
          : 'Gagal menyimpan freelancer.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleToggleStatus(freelancer: Freelancer) {
    try {
      await toggleFreelancerStatus(freelancer.id)
      await loadFreelancers()
    } catch (err: unknown) {
      setError(
        axios.isAxiosError<{ message?: string }>(err)
          ? err.response?.data?.message || 'Gagal mengubah status akun.'
          : 'Gagal mengubah status akun.',
      )
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1E293B]">
            Freelancer Management
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Kelola akun, status, dan aktivitas freelancer.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => {
              setLoading(true)
              void loadFreelancers()
            }}
            disabled={loading}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-medium text-[#475569] transition hover:bg-[#F8FAFC] disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          <button
            onClick={openCreateModal}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#6C2BDA] px-4 text-sm font-medium text-white transition hover:bg-[#5B21B6]"
          >
            <UserPlus size={16} />
            Tambah Freelancer
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Total Freelancer',
            value: stats.total,
            icon: Users,
            color: 'purple',
          },
          {
            label: 'Freelancer Aktif',
            value: activeCount,
            icon: Users,
            color: 'green',
          },
          {
            label: 'Freelancer Nonaktif',
            value: inactiveCount,
            icon: Users,
            color: 'orange',
          },
          {
            label: 'Total Assignment',
            value: assignmentCount,
            icon: BriefcaseBusiness,
            color: 'blue',
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-[#E5E7EB] bg-white p-5"
          >
            <div className="flex items-center gap-3">
              <div
                className={`rounded-xl p-3 ${
                  item.color === 'purple'
                    ? 'bg-purple-50 text-[#6C2BDA]'
                    : item.color === 'green'
                      ? 'bg-green-50 text-green-600'
                      : item.color === 'orange'
                        ? 'bg-orange-50 text-orange-600'
                        : 'bg-blue-50 text-blue-600'
                }`}
              >
                <item.icon size={22} />
              </div>

              <div>
                <p className="text-sm text-[#64748B]">{item.label}</p>
                <p className="text-2xl font-bold text-[#1E293B]">
                  {item.value}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Freelancer List */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold text-[#1E293B]">
            Daftar Freelancer
          </h2>

          <div className="relative w-full sm:max-w-xs">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau email..."
              className="h-10 w-full rounded-xl border border-[#E5E7EB] bg-white pl-9 pr-3 text-sm outline-none focus:border-[#6C2BDA] focus:ring-2 focus:ring-purple-100"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center">
            <RefreshCw className="mx-auto animate-spin text-[#6C2BDA]" />
            <p className="mt-3 text-sm text-[#64748B]">
              Memuat data freelancer...
            </p>
          </div>
        ) : error ? (
          <div className="rounded-xl bg-red-50 p-6 text-center text-sm text-red-600">
            {error}
            <button
              onClick={() => {
                setLoading(true)
                void loadFreelancers()
              }}
              className="mt-2 block w-full font-medium underline"
            >
              Coba lagi
            </button>
          </div>
        ) : freelancers.length === 0 ? (
          <div className="p-12 text-center">
            <Users size={40} className="mx-auto text-[#CBD5E1]" />

            <h3 className="mt-4 font-semibold text-[#1E293B]">
              {search
                ? 'Freelancer tidak ditemukan'
                : 'Belum ada Freelancer'}
            </h3>

            <p className="mt-1 text-sm text-[#64748B]">
              {search
                ? 'Coba kata pencarian lain.'
                : 'Tambahkan freelancer pertama untuk memulai.'}
            </p>

            {!search && (
              <button
                onClick={openCreateModal}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#6C2BDA] px-4 py-2 text-sm font-medium text-white hover:bg-[#5B21B6]"
              >
                <UserPlus size={16} />
                Tambah Freelancer
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-xs uppercase tracking-wide text-[#64748B]">
                  <th className="px-3 py-3 font-semibold">Freelancer</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Assignment</th>
                  <th className="px-3 py-3 font-semibold">Submission</th>
                  <th className="px-3 py-3 font-semibold">
                    Tanggal Bergabung
                  </th>
                  <th className="px-3 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>

              <tbody>
                {freelancers.map((freelancer) => (
                  <tr
                    key={freelancer.id}
                    className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#FAFAFC]"
                  >
                    <td className="px-3 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-50 text-sm font-semibold text-[#6C2BDA]">
                          {freelancer.name.trim().charAt(0).toUpperCase() || 'F'}
                        </div>

                        <div>
                          <p className="font-medium text-[#1E293B]">
                            {freelancer.name}
                          </p>
                          <p className="text-sm text-[#64748B]">
                            {freelancer.email}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-3 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          freelancer.isActive
                            ? 'bg-green-50 text-green-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {freelancer.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>

                    <td className="px-3 py-4 text-sm text-[#475569]">
                      {freelancer._count.assignments}
                    </td>

                    <td className="px-3 py-4 text-sm text-[#475569]">
                      <span className="inline-flex items-center gap-1">
                        <FileCheck2 size={15} />
                        {freelancer._count.submissions}
                      </span>
                    </td>

                    <td className="px-3 py-4 text-sm text-[#64748B]">
                      {new Date(freelancer.createdAt).toLocaleDateString(
                        'id-ID',
                        {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        },
                      )}
                    </td>

                    <td className="px-3 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => openEditModal(freelancer)}
                          title="Edit freelancer"
                          className="rounded-lg border border-[#E5E7EB] p-2 text-[#64748B] transition hover:border-purple-200 hover:bg-purple-50 hover:text-[#6C2BDA]"
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          onClick={() => handleToggleStatus(freelancer)}
                          title={
                            freelancer.isActive
                              ? 'Nonaktifkan akun'
                              : 'Aktifkan akun'
                          }
                          className={`rounded-lg border p-2 transition ${
                            freelancer.isActive
                              ? 'border-orange-200 text-orange-600 hover:bg-orange-50'
                              : 'border-green-200 text-green-600 hover:bg-green-50'
                          }`}
                        >
                          <Power size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && !error && pagination.total > 0 && (
          <div className="mt-4 flex flex-col gap-3 border-t border-[#E5E7EB] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-[#64748B]">
              Menampilkan {(page - 1) * pagination.limit + 1}–
              {Math.min(page * pagination.limit, pagination.total)} dari{' '}
              {pagination.total} freelancer
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || loading}
                className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm font-medium text-[#475569] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Sebelumnya
              </button>

              <span className="px-2 text-sm text-[#64748B]">
                {page} / {pagination.totalPages}
              </span>

              <button
                onClick={() =>
                  setPage((current) =>
                    Math.min(pagination.totalPages, current + 1),
                  )
                }
                disabled={page >= pagination.totalPages || loading}
                className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm font-medium text-[#475569] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !saving && setShowModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="freelancer-modal-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 id="freelancer-modal-title" className="text-lg font-bold text-[#1E293B]">
                {editing ? 'Edit Freelancer' : 'Tambah Freelancer'}
              </h2>

              <button
                onClick={() => setShowModal(false)}
                disabled={saving}
                className="rounded-lg p-1 text-[#64748B] hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#475569]">
                  Nama Lengkap
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm({ ...form, name: e.target.value })
                  }
                  placeholder="Nama freelancer"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm outline-none focus:border-[#6C2BDA] focus:ring-2 focus:ring-purple-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#475569]">
                  Email
                </label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) =>
                    setForm({ ...form, email: e.target.value })
                  }
                  placeholder="freelancer@email.com"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm outline-none focus:border-[#6C2BDA] focus:ring-2 focus:ring-purple-100"
                />
              </div>

              {!editing && (
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#475569]">
                    Password
                  </label>
                  <input
                    required
                    minLength={8}
                    type="password"
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) =>
                      setForm({ ...form, password: e.target.value })
                    }
                    placeholder="Minimal 8 karakter"
                    className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm outline-none focus:border-[#6C2BDA] focus:ring-2 focus:ring-purple-100"
                  />
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Password awal untuk login freelancer.
                  </p>
                </div>
              )}

              {formError && (
                <div className="rounded-xl bg-red-50 p-3 text-sm text-red-600">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  disabled={saving}
                  className="h-10 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium text-[#475569] hover:bg-slate-50"
                >
                  Batal
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 rounded-xl bg-[#6C2BDA] px-4 text-sm font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50"
                >
                  {saving
                    ? 'Menyimpan...'
                    : editing
                      ? 'Simpan Perubahan'
                      : 'Tambah Freelancer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
