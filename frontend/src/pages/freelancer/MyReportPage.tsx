import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Clock3, RotateCcw } from 'lucide-react'
import { portalApi } from '@/services/workflow.service'
import { Card, ErrorState, LoadingState, Page, PageHeader, Table } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { PeriodSelect } from '@/components/workflow/PeriodSelect'
import { periodRange } from '@/lib/period'
import { CONTENT_LABEL, fmtDate, type ContentType } from '@/lib/format'

type ListKey = 'completed' | 'onTime' | 'revisions'

/** FR-09 Laporan Saya with drill-down lists FR-09a..c. */
export default function MyReportPage() {
  const [range, setRange] = useState(() => periodRange('month'))
  const [list, setList] = useState<ListKey | null>(null)
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['my-report', range], queryFn: () => portalApi.report(range.from, range.to) })
  const onTimeRate = data && data.completed ? Math.round((data.onTime / data.completed) * 100) : 0
  const rows = (data?.tasks ?? []).filter((t) => (list === 'onTime' ? !t.deadline || new Date(t.completedAt) <= new Date(t.deadline) : list === 'revisions' ? t.revisionCount > 0 : true))
  return (
    <Page>
      <PageHeader title="Laporan Saya" subtitle="Rekap karya Anda per periode" />
      <PeriodSelect onChange={setRange} />
      {isLoading && <LoadingState />}
      {isError && <ErrorState message="Gagal memuat laporan." onRetry={() => refetch()} />}
      {data && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            { key: 'completed' as const, value: data.completed, label: 'Tugas selesai', icon: <CheckCircle2 size={20} />, bg: 'bg-[#10B981]' },
            { key: 'onTime' as const, value: `${onTimeRate}%`, label: 'Tepat waktu', icon: <Clock3 size={20} />, bg: 'bg-[#F59E0B]' },
            { key: 'revisions' as const, value: data.avgRevisions.toLocaleString('id-ID'), label: 'Rata-rata revisi', icon: <RotateCcw size={20} />, bg: 'bg-[#6C2BD9]' },
          ].map((c) => (
            <button key={c.key} type="button" onClick={() => setList(list === c.key ? null : c.key)} className={cx('flex items-center gap-4 rounded-[20px] border-2 bg-white p-5 text-left', list === c.key ? 'border-[#6C2BD9]' : 'border-[#EDE9FE]')}>
              <span className={`flex h-12 w-12 items-center justify-center rounded-full text-white ${c.bg}`}>{c.icon}</span>
              <span>
                <span className="block text-3xl font-bold text-[#1E293B]">{c.value}</span>
                <span className="text-xs text-[#64748B]">{c.label}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {data && (
        <Card className="p-6">
          <h2 className="mb-4 font-semibold text-[#1E293B]">{list === 'onTime' ? 'Tepat waktu' : list === 'revisions' ? 'Tugas dengan revisi' : 'Tugas selesai'}</h2>
          {rows.length === 0 ? (
            <p className="text-sm text-[#64748B]">Belum ada tugas selesai pada periode ini. Tugas aktif: {data.active}.</p>
          ) : (
            <Table head={['Judul', 'Jenis', 'Tenggat', 'Selesai', 'Revisi']}>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td className="font-semibold">{t.title}</td>
                  <td>{t.contentType ? CONTENT_LABEL[t.contentType as ContentType] : '—'}</td>
                  <td>{fmtDate(t.deadline)}</td>
                  <td>{fmtDate(t.completedAt)}</td>
                  <td>{t.revisionCount}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}
    </Page>
  )
}
