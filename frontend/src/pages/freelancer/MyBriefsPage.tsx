import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Lock } from 'lucide-react'
import { portalApi } from '@/services/workflow.service'
import { Card, Chip, EmptyState, ErrorState, LoadingState, Page, PageHeader } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { StatusChip } from '@/components/workflow/TaskBits'
import { fmtDate } from '@/lib/format'

/** FR-08 Brief Tugas — read-only (UC-04). */
export default function MyBriefsPage() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['my-briefs'], queryFn: portalApi.briefs })
  const [selected, setSelected] = useState<string | null>(null)
  const brief = data?.find((b) => b.id === selected) ?? data?.[0]
  return (
    <Page>
      <PageHeader title="Brief" subtitle="Brief dari proyek yang ditugaskan kepada Anda" />
      {isLoading && <LoadingState />}
      {isError && <ErrorState message="Gagal memuat brief." onRetry={() => refetch()} />}
      {data?.length === 0 && <Card><EmptyState title="Belum ada brief" /></Card>}
      {brief && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[320px_1fr]">
          <Card className="flex flex-col gap-2 p-3">
            {data!.map((b) => (
              <button key={b.id} type="button" onClick={() => setSelected(b.id)} className={cx('rounded-2xl px-4 py-3 text-left', b.id === brief.id ? 'bg-[#F3EEFD]' : 'hover:bg-[#F8F9FA]')}>
                <span className="block text-sm font-semibold text-[#1E293B]">{b.title}</span>
                <span className="text-xs text-[#64748B]">{b.project.name} · {fmtDate(b.updatedAt)}</span>
              </button>
            ))}
          </Card>
          <Card className="p-6">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold text-[#1E293B]">{brief.title}</h2>
              <Chip tone="neutral" icon={<Lock size={12} />}>Hanya baca</Chip>
            </div>
            <p className="text-xs text-[#64748B]">{brief.project.name} · oleh {brief.createdBy.name}</p>
            <p className="mt-4 whitespace-pre-wrap rounded-2xl bg-[#F8F9FA] p-4 text-sm text-[#475569]">{brief.content}</p>
            <h3 className="mt-6 text-sm font-semibold text-[#1E293B]">Tugas Anda di brief ini</h3>
            <ul className="mt-2 flex flex-col gap-2">
              {brief.tasks.map((t) => (
                <li key={t.id}>
                  <Link to={`/freelancer/tasks/${t.id}`} className="flex items-center justify-between rounded-2xl bg-[#F8F9FA] px-4 py-3 text-sm hover:bg-[#F3EEFD]">
                    <span className="font-medium">{t.title}</span>
                    <span className="flex items-center gap-3"><StatusChip status={t.status} /> <span className="text-xs text-[#64748B]">{fmtDate(t.deadline)}</span></span>
                  </Link>
                </li>
              ))}
              {brief.tasks.length === 0 && <li className="text-sm text-[#64748B]">Tidak ada tugas Anda yang terhubung langsung ke brief ini.</li>}
            </ul>
          </Card>
        </div>
      )}
    </Page>
  )
}
