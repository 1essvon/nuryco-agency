import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, ClipboardCheck, MessageSquare } from 'lucide-react'
import { reviewQueueApi } from '@/services/workflow.service'
import { Avatar, Button, Card, EmptyState, ErrorState, LoadingState, Page, PageHeader, Table } from '@/components/ui/kit'
import StepChip from '@/components/workflow/StepChip'
import { StatCard } from '@/components/workflow/PayrollStats'
import { StatusChip } from '@/components/workflow/TaskBits'
import { fmtDate, fmtDateTime } from '@/lib/format'

/** FH-11 Antrean Review (UC-14/15): drafts waiting for a decision and recent decisions. */
export default function ReviewPage() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['review-queue'], queryFn: reviewQueueApi.get, refetchInterval: 60_000 })
  return (
    <Page>
      <PageHeader
        title="Antrean Review"
        subtitle="Draft yang menunggu keputusan Anda"
        titleAside={<StepChip steps={['Tinjau draft', 'Setujui atau minta revisi', 'Eskalasi bila perlu']} />}
      />
      {isLoading && <LoadingState />}
      {isError && <ErrorState message="Gagal memuat antrean review." onRetry={() => refetch()} />}
      {data && (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <StatCard icon={<ClipboardCheck size={22} />} bg="bg-[#6C2BD9]" value={data.stats.pending} label="Menunggu review" />
            <StatCard icon={<MessageSquare size={22} />} bg="bg-[#F59E0B]" value={data.stats.inRevision} label="Dalam revisi" />
            <StatCard icon={<CheckCircle2 size={22} />} bg="bg-[#10B981]" value={data.stats.approvedThisWeek} label="Disetujui minggu ini" />
          </div>
          <Card className="p-6">
            <h2 className="mb-4 font-semibold text-[#1E293B]">Menunggu keputusan</h2>
            {data.pending.length === 0 ? (
              <EmptyState title="Tidak ada draft yang menunggu" description="Draft baru akan muncul di sini setelah freelancer mengunggahnya." />
            ) : (
              <Table head={['Judul', 'Freelancer', 'Versi', 'Diunggah', 'Status', '']}>
                {data.pending.map((s) => (
                  <tr key={s.id}>
                    <td className="font-semibold text-[#1E293B]">
                      {s.task.title}
                      <span className="block text-xs font-normal text-[#64748B]">{s.task.project.branch?.name ?? s.task.project.name}</span>
                    </td>
                    <td><span className="flex items-center gap-2"><Avatar name={s.submittedBy.name} size={24} /> {s.submittedBy.name}</span></td>
                    <td>v{s.version}</td>
                    <td>{fmtDateTime(s.submittedAt)}</td>
                    <td><StatusChip status={s.task.status} /></td>
                    <td className="text-right"><Link to={`/tasks/${s.taskId}`}><Button className="h-10">Tinjau Draft</Button></Link></td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
          <Card className="p-6">
            <h2 className="mb-4 font-semibold text-[#1E293B]">Riwayat keputusan terbaru</h2>
            {data.recent.length === 0 ? (
              <p className="text-sm text-[#64748B]">Belum ada keputusan.</p>
            ) : (
              <Table head={['Judul', 'Freelancer', 'Keputusan', 'Tanggal', 'Status']}>
                {data.recent.map((s) => (
                  <tr key={s.id}>
                    <td className="font-semibold"><Link className="hover:text-[#6C2BD9]" to={`/tasks/${s.taskId}`}>{s.task.title}</Link></td>
                    <td><span className="flex items-center gap-2"><Avatar name={s.submittedBy.name} size={24} /> {s.submittedBy.name}</span></td>
                    <td>{s.status === 'APPROVED' ? 'Setuju' : 'Minta revisi'}{s.reviewedBy && <span className="block text-xs text-[#64748B]">oleh {s.reviewedBy.name}</span>}</td>
                    <td>{fmtDate(s.reviewedAt)}</td>
                    <td><StatusChip status={s.task.status} /></td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </>
      )}
    </Page>
  )
}
