import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { portalApi } from '@/services/workflow.service'
import { Card, Chip, EmptyState, ErrorState, LoadingState, Page, PageHeader, Table } from '@/components/ui/kit'
import { StatusChip } from '@/components/workflow/TaskBits'
import { CONTENT_LABEL, fmtDate } from '@/lib/format'

/** FR-10 Riwayat Tugas: completed tasks and tasks handed over from you. */
export default function HistoryPage() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['my-history'], queryFn: portalApi.history })
  return (
    <Page>
      <PageHeader title="Riwayat Tugas" subtitle="Tugas yang sudah selesai atau dialihkan" />
      <Card className="p-6">
        {isLoading && <LoadingState />}
        {isError && <ErrorState message="Gagal memuat riwayat." onRetry={() => refetch()} />}
        {data?.length === 0 && <EmptyState title="Belum ada riwayat" />}
        {!!data?.length && (
          <Table head={['Judul', 'Proyek', 'Jenis', 'Status', 'Tenggat', 'Revisi', 'Diperbarui']}>
            {data.map((t) => {
              const handedOver = t.assignments.some((a) => a.status === 'TAKEN_OVER')
              return (
                <tr key={t.id}>
                  <td className="font-semibold"><Link className="hover:text-[#6C2BD9]" to={`/freelancer/tasks/${t.id}`}>{t.title}</Link></td>
                  <td>{t.project.name}</td>
                  <td>{t.contentType ? CONTENT_LABEL[t.contentType] : '—'}</td>
                  <td>{handedOver ? <Chip tone="primary">Dialihkan</Chip> : <StatusChip status={t.status} />}</td>
                  <td>{fmtDate(t.deadline)}</td>
                  <td>{t.revisionCount}</td>
                  <td>{fmtDate(t.updatedAt)}</td>
                </tr>
              )
            })}
          </Table>
        )}
      </Card>
    </Page>
  )
}
