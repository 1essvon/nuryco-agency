import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { CalendarX2, CheckCircle2, ChevronRight, Clock3, FileText } from 'lucide-react'
import { downloadBlob, reportApi, type ReportRow } from '@/services/workflow.service'
import { Button, Card, EmptyState, ErrorState, LoadingState, Page, PageHeader, Table } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { useToast } from '@/components/ui/toast-context'
import { PeriodSelect } from '@/components/workflow/PeriodSelect'
import { periodRange } from '@/lib/period'
import { StatusChip } from '@/components/workflow/TaskBits'
import ReportTabs from '@/components/workflow/ReportTabs'
import { CONTENT_LABEL, errorMessage, fmtDate } from '@/lib/format'

const BAR = ['bg-[#C4B5FD]', 'bg-[#93C5FD]', 'bg-[#F9A8D4]', 'bg-[#86E3CF]']
type ListKey = 'total' | 'completed' | 'postLate' | 'onTime' | 'late'
const LIST_TITLE: Record<ListKey, string> = {
  total: 'Total konten',
  completed: 'Konten selesai',
  postLate: 'Posting terlambat',
  onTime: 'Tepat waktu',
  late: 'Terlambat',
}
const FILTERS: Record<ListKey, (r: ReportRow) => boolean> = {
  total: () => true,
  completed: (r) => r.completed,
  postLate: (r) => r.postLate,
  onTime: (r) => r.onTime,
  late: (r) => r.late,
}

/** FH-13 / MH-14 Laporan Progres (UC-18) with drill-down lists FH-13a..d. */
export default function ReportsPage() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [range, setRange] = useState(() => periodRange('month'))
  const list = params.get('list') as ListKey | null
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['report', range], queryFn: () => reportApi.progress(range) })
  const download = useMutation({
    mutationFn: () => reportApi.csv(range),
    onSuccess: (blob) => downloadBlob(blob, `laporan-progres-${range.from.slice(0, 10)}.csv`),
    onError: (e) => toast(errorMessage(e, 'Gagal mengunduh laporan.'), 'error'),
  })
  const openList = (k: ListKey | null) => {
    const next = new URLSearchParams(params)
    if (k) next.set('list', k)
    else next.delete('list')
    setParams(next)
  }

  const s = data?.summary
  const onTimeRate = s && s.completed ? Math.round((s.onTime / s.completed) * 100) : 0
  const stats: Array<{ key: ListKey; value: string | number; label: string; icon: React.ReactNode; bg: string }> = s
    ? [
        { key: 'total', value: s.total, label: 'Total konten', icon: <FileText size={20} />, bg: 'bg-[#6C2BD9]' },
        { key: 'completed', value: s.completed, label: 'Selesai', icon: <CheckCircle2 size={20} />, bg: 'bg-[#10B981]' },
        { key: 'postLate', value: s.postLate, label: 'Posting terlambat', icon: <CalendarX2 size={20} />, bg: 'bg-[#E11D48]' },
        { key: 'onTime', value: `${onTimeRate}%`, label: 'Tepat waktu', icon: <Clock3 size={20} />, bg: 'bg-[#F59E0B]' },
      ]
    : []

  return (
    <Page>
      <PageHeader
        title={list ? `Laporan · ${LIST_TITLE[list]}` : 'Laporan Progres'}
        subtitle="Rekap hasil produksi per periode"
        back={list ? { to: '/reports', label: 'Laporan Progres' } : undefined}
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()}>Unduh PDF</Button>
            <Button loading={download.isPending} onClick={() => download.mutate()}>Unduh Laporan (CSV)</Button>
          </>
        }
      />
      {!list && <ReportTabs />}
      <PeriodSelect onChange={setRange} />
      {isLoading && <LoadingState label="Menyusun laporan..." />}
      {isError && <ErrorState message="Gagal menyusun laporan." onRetry={() => refetch()} />}

      {data && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((st) => (
            <button
              key={st.key}
              type="button"
              onClick={() => openList(st.key)}
              className={cx('flex items-center gap-4 rounded-[20px] border-2 bg-white p-5 text-left', list === st.key ? 'border-[#6C2BD9]' : 'border-[#EDE9FE]')}
            >
              <span className={cx('flex h-12 w-12 items-center justify-center rounded-full text-white', st.bg)}>{st.icon}</span>
              <span className="flex-1">
                <span className="block text-3xl font-bold text-[#1E293B]">{st.value}</span>
                <span className="text-xs text-[#64748B]">{st.label}</span>
              </span>
              <ChevronRight size={18} className="text-[#6C2BD9]" />
            </button>
          ))}
        </div>
      )}

      {data && list && (
        <Card className="p-6">
          {data.tasks.filter(FILTERS[list]).length === 0 ? (
            <EmptyState title="Tidak ada konten pada daftar ini" />
          ) : (
            <Table head={['Judul', 'Cabang', 'Jenis', 'Penanggung jawab', 'Status', 'Tenggat', 'Selesai', 'Revisi']}>
              {data.tasks.filter(FILTERS[list]).map((r) => (
                <tr key={r.id}>
                  <td className="font-semibold"><Link className="hover:text-[#6C2BD9]" to={`/tasks/${r.id}`}>{r.title}</Link></td>
                  <td>{r.branchName ?? r.projectName}</td>
                  <td>{r.contentType ? CONTENT_LABEL[r.contentType] : '—'}</td>
                  <td>{r.assignee ?? '—'}</td>
                  <td><StatusChip status={r.status} /></td>
                  <td>{fmtDate(r.deadline)}</td>
                  <td>{fmtDate(r.completedAt)}</td>
                  <td>{r.revisionCount}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      {data && !list && (
        <>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_360px]">
            <Card className="p-6">
              <h2 className="font-semibold text-[#1E293B]">Progres per Cabang</h2>
              <div className="mt-5 flex flex-col gap-5">
                {data.byBranch.map((b, i) => (
                  <div key={b.branch}>
                    <div className="flex justify-between text-sm font-semibold text-[#1E293B]">
                      <span>{b.branch}</span>
                      <span>{b.progress}%</span>
                    </div>
                    <div className="mt-2 h-2 rounded bg-[#F1F3F5]">
                      <div className={cx('h-2 rounded', BAR[i % 4])} style={{ width: `${b.progress}%` }} />
                    </div>
                  </div>
                ))}
                {data.byBranch.length === 0 && <p className="text-sm text-[#64748B]">Tidak ada data pada periode ini.</p>}
              </div>
            </Card>
            <Card className="p-6">
              <h2 className="font-semibold text-[#1E293B]">Status Konten</h2>
              <ul className="mt-4 divide-y divide-[#E5E7EB] text-sm">
                {[
                  ['TODO', 'Belum Dikerjakan', 'bg-[#64748B]'],
                  ['IN_PROGRESS', 'Sedang Dikerjakan', 'bg-[#0284C7]'],
                  ['REVIEW', 'Menunggu Review', 'bg-[#6C2BD9]'],
                  ['COMPLETED', 'Selesai', 'bg-[#10B981]'],
                ].map(([k, l, c]) => (
                  <li key={k} className="flex items-center gap-3 py-3">
                    <span className={cx('h-2.5 w-2.5 rounded-full', c)} />
                    <span className="flex-1 text-[#475569]">{l}</span>
                    <span className="font-semibold text-[#1E293B]">{data.byStatus[k as keyof typeof data.byStatus]}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
          <Card className="p-6">
            <h2 className="mb-4 font-semibold text-[#1E293B]">Ringkasan per Cabang</h2>
            <Table head={['Cabang', 'Selesai', 'Terlambat', 'Rata-rata revisi', 'Tepat waktu']}>
              {data.byBranch.map((b) => (
                <tr key={b.branch}>
                  <td className="font-semibold">{b.branch}</td>
                  <td>{b.completed}</td>
                  <td>{b.late}</td>
                  <td>{b.avgRevisions.toLocaleString('id-ID')} kali</td>
                  <td>{b.onTimeRate}%</td>
                </tr>
              ))}
            </Table>
            <p className="mt-4 text-xs text-[#64748B]">
              Rata-rata revisi keseluruhan: {s?.avgRevisions.toLocaleString('id-ID')} kali ·{' '}
              <button type="button" className="font-semibold text-[#6C2BD9]" onClick={() => openList('late')}>
                {s?.late} konten terlambat
              </button>
            </p>
          </Card>
        </>
      )}
    </Page>
  )
}
