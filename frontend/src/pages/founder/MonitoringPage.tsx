import { useState } from 'react'
import { Search, RotateCcw } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import Header from '@/components/dashboard/Header'
import MonitoringKanban from '@/components/dashboard/MonitoringKanban'
import { getMonitoringTasks } from '@/services/monitoring.service'

export default function MonitoringPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['monitoring-tasks'],
    queryFn: getMonitoringTasks,
  })

  const [search, setSearch] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')

  const tasks = data?.data ?? []

  const branches = Array.from(
    new Map(
      tasks.map((task) => [
        task.project.branch.id,
        task.project.branch.name,
      ]),
    ),
  )

  const filteredTasks = tasks.filter((task) => {
    const searchTerm = search.toLowerCase().trim()

    const matchesSearch =
      !searchTerm ||
      task.title.toLowerCase().includes(searchTerm) ||
      task.project.name.toLowerCase().includes(searchTerm) ||
      task.project.client.toLowerCase().includes(searchTerm) ||
      task.project.branch.name.toLowerCase().includes(searchTerm) ||
      task.freelancers.some((freelancer) =>
        freelancer.name.toLowerCase().includes(searchTerm),
      )

    const matchesBranch =
      !branchFilter || task.project.branch.id === branchFilter

    const matchesStatus =
      !statusFilter || task.status === statusFilter

    const matchesPriority =
      !priorityFilter || task.priority === priorityFilter

    return (
      matchesSearch &&
      matchesBranch &&
      matchesStatus &&
      matchesPriority
    )
  })

  function resetFilters() {
    setSearch('')
    setBranchFilter('')
    setStatusFilter('')
    setPriorityFilter('')
  }

  return (
    <div className="min-h-full p-6 lg:p-8">
      <Header />

      <div className="mt-8">
        {/* Page Title */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-[#1E293B]">
            Pemantauan
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Pantau progres seluruh proyek dan task freelancer.
          </p>
        </div>

        {/* Filters */}
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-[#E9E7EF] bg-white p-4 xl:flex-row xl:items-center">
          {/* Search */}
          <div className="relative min-w-0 flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"
            />

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari task, proyek, client, freelancer..."
              className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white pl-10 pr-4 text-sm text-[#1E293B] outline-none transition focus:border-[#6C2BDA] focus:ring-2 focus:ring-[#6C2BDA]/10"
            />
          </div>

          {/* Branch Filter */}
          <select
            value={branchFilter}
            onChange={(event) => setBranchFilter(event.target.value)}
            className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm text-[#475569] outline-none focus:border-[#6C2BDA] xl:w-[200px]"
          >
            <option value="">Semua Cabang</option>
            {branches.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm text-[#475569] outline-none focus:border-[#6C2BDA] xl:w-[200px]"
          >
            <option value="">Semua Status</option>
            <option value="TODO">Belum Dimulai</option>
            <option value="IN_PROGRESS">Sedang Dikerjakan</option>
            <option value="REVIEW">Review</option>
            <option value="REVISION">Revisi</option>
            <option value="COMPLETED">Selesai</option>
          </select>

          {/* Priority Filter */}
          <select
            value={priorityFilter}
            onChange={(event) => setPriorityFilter(event.target.value)}
            className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm text-[#475569] outline-none focus:border-[#6C2BDA] xl:w-[180px]"
          >
            <option value="">Semua Prioritas</option>
            <option value="LOW">Rendah</option>
            <option value="MEDIUM">Sedang</option>
            <option value="HIGH">Tinggi</option>
            <option value="URGENT">Urgent</option>
          </select>

          {/* Reset */}
          <button
            type="button"
            onClick={resetFilters}
            className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium text-[#64748B] transition hover:bg-[#F8F9FA] hover:text-[#1E293B]"
          >
            <RotateCcw size={15} />
            Reset Filter
          </button>
        </div>

        {/* Results Info */}
        <div className="mb-4 flex items-center justify-between">
          <p className="text-sm text-[#64748B]">
            Menampilkan{' '}
            <span className="font-semibold text-[#1E293B]">
              {filteredTasks.length}
            </span>{' '}
            dari{' '}
            <span className="font-semibold text-[#1E293B]">
              {data?.total ?? 0}
            </span>{' '}
            task
          </p>
        </div>

        {/* Loading */}
        {isLoading && (
          <div className="rounded-2xl border border-[#E9E7EF] bg-white p-8 text-center">
            <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-[#E7DEFE] border-t-[#6C2BDA]" />
            <p className="text-sm text-[#64748B]">
              Memuat data pemantauan...
            </p>
          </div>
        )}

        {/* Error */}
        {isError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
            <p className="font-medium text-red-600">
              Gagal memuat data pemantauan.
            </p>
            <p className="mt-1 text-sm text-red-500">
              Periksa koneksi backend dan coba muat ulang halaman.
            </p>
          </div>
        )}

        {/* Kanban */}
        {data && (
          <MonitoringKanban tasks={filteredTasks} />
        )}
      </div>
    </div>
  )
}
