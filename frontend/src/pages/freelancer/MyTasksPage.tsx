import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ClipboardCheck, MessageSquare, Play, UserRound } from 'lucide-react'
import { useAuth } from '@/contexts/useAuth'
import { freelancerPortalService } from '@/services/freelancer-portal.service'
import { Button, Card, Chip, EmptyState, ErrorState, LoadingState, Page, PageHeader, Pills, Table } from '@/components/ui/kit'
import OnboardingGuide from '@/components/workflow/OnboardingGuide'
import { StatusChip } from '@/components/workflow/TaskBits'
import { CONTENT_LABEL, fmtDate, type TaskStatus } from '@/lib/format'

type Filter = 'ALL' | 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'REVISION'

/** FR-02 Tugas Saya with filters (Belum Dikerjakan, Sedang dikerjakan, Menunggu review, Perlu revisi). */
export default function MyTasksPage() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Filter>((params.get('status') as Filter) || 'ALL')
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['my-tasks'], queryFn: freelancerPortalService.getTasks })
  const active = (data ?? []).filter((t) => t.status !== 'COMPLETED')
  const count = (s: TaskStatus) => active.filter((t) => t.status === s).length
  const rows = active.filter((t) => filter === 'ALL' || t.status === filter)

  return (
    <Page>
      <OnboardingGuide />
      <PageHeader title="Tugas Saya" subtitle={`Halo, ${user?.name ?? ''}. Ini tugas produksi Anda`} />
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {[
          { label: 'Sedang dikerjakan', value: count('IN_PROGRESS'), icon: <Play size={20} />, bg: 'bg-[#0284C7]' },
          { label: 'Menunggu review', value: count('REVIEW'), icon: <ClipboardCheck size={20} />, bg: 'bg-[#6C2BD9]' },
          { label: 'Perlu revisi', value: count('REVISION'), icon: <MessageSquare size={20} />, bg: 'bg-[#F59E0B]' },
        ].map((c) => (
          <Card key={c.label} className="flex items-center gap-4">
            <span className={`flex h-12 w-12 items-center justify-center rounded-full text-white ${c.bg}`}>{c.icon}</span>
            <span>
              <span className="block text-3xl font-bold text-[#1E293B]">{c.value}</span>
              <span className="text-xs text-[#64748B]">{c.label}</span>
            </span>
          </Card>
        ))}
      </div>
      <Pills<Filter>
        value={filter}
        onChange={(v) => {
          setFilter(v)
          setParams(v === 'ALL' ? {} : { status: v }, { replace: true })
        }}
        items={[
          { value: 'ALL', label: 'Semua' },
          { value: 'TODO', label: 'Belum Dikerjakan' },
          { value: 'IN_PROGRESS', label: 'Sedang Dikerjakan' },
          { value: 'REVIEW', label: 'Menunggu Review' },
          { value: 'REVISION', label: 'Perlu Revisi' },
        ]}
      />
      <Card className="p-6">
        {isLoading && <LoadingState />}
        {isError && <ErrorState message="Gagal memuat tugas." onRetry={() => refetch()} />}
        {data && rows.length === 0 && <EmptyState title="Tidak ada tugas" description="Tugas baru akan muncul di sini saat ditugaskan." />}
        {rows.length > 0 && (
          <Table head={['Judul', 'Cabang', 'Jenis', 'Status', 'Tenggat', '']}>
            {rows.map((t, i) => (
              <tr key={t.id}>
                <td>
                  <span className="font-semibold text-[#1E293B]">{t.title}</span>
                  {t.helpRequests.some((h) => h.status === 'OPEN') && <Chip tone="warning" className="ml-2">Butuh Bantuan</Chip>}
                  {t.takenOverAt && <Chip tone="primary" className="mt-1 flex w-fit" icon={<UserRound size={12} />}>Diambil alih Founder</Chip>}
                </td>
                <td>{t.project.branch?.name ?? t.project.name}</td>
                <td>{t.contentType ? CONTENT_LABEL[t.contentType] : '—'}</td>
                <td><StatusChip status={t.status} /></td>
                <td>{fmtDate(t.deadline)}</td>
                <td className="text-right">
                  <Link to={`/freelancer/tasks/${t.id}`}>
                    <Button variant={i === 0 ? 'primary' : 'outline'} className="h-10 w-24">{t.takenOverAt ? 'Lihat' : 'Buka'}</Button>
                  </Link>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </Page>
  )
}
