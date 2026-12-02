import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, LifeBuoy, Search, UserRound } from 'lucide-react'
import { kanbanApi, type KanbanTask } from '@/services/workflow.service'
import { Avatar, EmptyState, ErrorState, inputClass, LoadingState, Page, PageHeader } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { ContentChip, DeadlineChip, FlagChips } from '@/components/workflow/TaskBits'

const COLUMNS = [
  { key: 'TODO', label: 'Belum Dikerjakan', dot: 'bg-[#64748B]' },
  { key: 'IN_PROGRESS', label: 'Sedang Dikerjakan', dot: 'bg-[#0284C7]' },
  { key: 'REVIEW', label: 'Menunggu Review', dot: 'bg-[#F59E0B]' },
  { key: 'COMPLETED', label: 'Selesai', dot: 'bg-[#10B981]' },
] as const

const FLAG_LABEL: Record<string, string> = {
  atRisk: 'Berisiko telat',
  noUpdate: 'Tanpa pembaruan',
  help: 'Butuh Bantuan',
  takenOver: 'Diambil alih',
  revision: 'Perlu revisi',
  revisionExcess: 'Revisi berlebih',
}

function KanbanCard({ task }: { task: KanbanTask }) {
  const red = task.flags.isAtRisk && task.status !== 'COMPLETED'
  return (
    <Link
      to={`/tasks/${task.id}`}
      className={cx(
        'block rounded-2xl bg-[#F8F9FA] p-3 transition-shadow hover:shadow-md',
        red && 'ring-2 ring-[#E11D48]/60 bg-[#FFF5F5]',
      )}
    >
      <div className={cx('mb-2 h-1 rounded-full', red ? 'bg-[#E11D48]' : 'bg-[#BDA6F8]')} />
      <ContentChip type={task.contentType} />
      <p className="mt-2 text-sm font-semibold text-[#1E293B]">{task.title}</p>
      <p className="text-[11px] text-[#64748B]">{task.project.branch?.name ?? task.project.name}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <FlagChips flags={task.flags} />
      </div>
      <div className="mt-2 flex items-center justify-between">
        {task.primaryAssignee ? (
          <span className="flex items-center gap-2 text-xs text-[#475569]">
            <Avatar name={task.primaryAssignee.name} size={24} />
            {task.freelancers.length > 1 && `+${task.freelancers.length - 1}`}
          </span>
        ) : (
          <span className="text-xs text-[#94A3B8]">Belum ditugaskan</span>
        )}
        {task.status !== 'COMPLETED' && <DeadlineChip days={task.flags.daysUntilDeadline} state={task.flags.deadlineState} />}
      </div>
    </Link>
  )
}

/** FH-03 / MH-03 Kanban Pemantauan (UC-06), 4 columns; REVISION shown in "Sedang Dikerjakan". */
export default function KanbanPage() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const flag = params.get('flag') ?? ''
  const query = {
    flag: flag || undefined,
    branchId: params.get('branchId') || undefined,
    projectId: params.get('projectId') || undefined,
    assigneeId: params.get('assigneeId') || undefined,
    search: search.trim() || undefined,
  }
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['kanban', query],
    queryFn: () => kanbanApi.list(query),
  })
  const focusColumn = params.get('column')

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const toggleFlag = (value: string) => setParam('flag', flag === value ? '' : value)

  const grouped = useMemo(() => {
    const out: Record<string, KanbanTask[]> = { TODO: [], IN_PROGRESS: [], REVIEW: [], COMPLETED: [] }
    for (const t of data?.data ?? []) out[t.flags.column].push(t)
    return out
  }, [data])

  return (
    <Page>
      <PageHeader
        title="Pemantauan"
        subtitle="Status seluruh tugas produksi konten per proyek cabang"
        actions={
          <label className="relative">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#64748B]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari tugas"
              aria-label="Cari tugas"
              className={cx(inputClass, 'w-60 rounded-full pl-10')}
            />
          </label>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter cabang"
          value={params.get('branchId') ?? ''}
          onChange={(e) => setParam('branchId', e.target.value)}
          className="h-10 rounded-xl border-[1.5px] border-[#6C2BD9] bg-white px-3 text-sm font-semibold text-[#1E293B]"
        >
          <option value="">Semua Cabang</option>
          {data?.filters.branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        <select
          aria-label="Filter proyek"
          value={params.get('projectId') ?? ''}
          onChange={(e) => setParam('projectId', e.target.value)}
          className="h-10 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm"
        >
          <option value="">Semua Proyek</option>
          {data?.filters.projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select
          aria-label="Filter penanggung jawab"
          value={params.get('assigneeId') ?? ''}
          onChange={(e) => setParam('assigneeId', e.target.value)}
          className="h-10 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm"
        >
          <option value="">Semua Penanggung Jawab</option>
          {data?.filters.assignees.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={flag === 'takenOver'}
          onClick={() => toggleFlag('takenOver')}
          className={cx('flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold', flag === 'takenOver' ? 'border-[#6C2BD9] bg-[#F3EEFD] text-[#6C2BD9]' : 'border-[#E5E7EB] bg-white text-[#475569]')}
        >
          <UserRound size={14} /> Diambil alih Founder
        </button>
        <button
          type="button"
          aria-pressed={flag === 'help'}
          onClick={() => toggleFlag('help')}
          className={cx('ml-auto flex h-10 items-center gap-2 rounded-full px-4 text-xs font-semibold', flag === 'help' ? 'bg-[#F59E0B] text-white' : 'bg-[#FEF3C7] text-[#B45309]')}
        >
          <LifeBuoy size={14} /> Butuh Bantuan
        </button>
        {flag && flag !== 'help' && flag !== 'takenOver' && (
          <button type="button" onClick={() => setParam('flag', '')} className="flex h-10 items-center gap-2 rounded-full bg-[#FFE4E6] px-4 text-xs font-semibold text-[#BE123C]">
            <AlertTriangle size={14} /> {FLAG_LABEL[flag] ?? flag} ✕
          </button>
        )}
      </div>

      {isLoading && <LoadingState />}
      {isError && <ErrorState message="Gagal memuat Kanban." onRetry={() => refetch()} />}
      {data && data.data.length === 0 && <EmptyState title="Tidak ada tugas" description="Ubah filter atau tambahkan tugas di halaman Brief." />}

      {data && data.data.length > 0 && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => (
            <section
              key={col.key}
              aria-label={col.label}
              className={cx('flex min-h-[320px] flex-col gap-3 rounded-[20px] bg-white p-3 shadow-[0_4px_16px_rgba(30,41,59,0.06)]', focusColumn === col.key && 'ring-2 ring-[#6C2BD9]')}
            >
              <header className="flex items-center justify-between px-2 pt-2">
                <span className="flex items-center gap-2 text-sm font-semibold text-[#1E293B]">
                  <span className={cx('h-2 w-2 rounded-full', col.dot)} />
                  {col.label}
                </span>
                <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-[#F3EEFD] px-2 text-xs font-semibold text-[#6C2BD9]">
                  {grouped[col.key].length}
                </span>
              </header>
              {grouped[col.key].map((t) => (
                <KanbanCard key={t.id} task={t} />
              ))}
              {grouped[col.key].length === 0 && <p className="px-2 py-6 text-center text-xs text-[#94A3B8]">Kosong</p>}
            </section>
          ))}
        </div>
      )}
    </Page>
  )
}
