import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, CheckCircle2, Clock3, FileText } from 'lucide-react'
import { useAuth } from '@/contexts/useAuth'
import { payrollApi } from '@/services/workflow.service'
import { Button, Card, Chip, EmptyState, ErrorState, LoadingState, Page, PageHeader } from '@/components/ui/kit'
import AdjustmentModal from '@/components/workflow/AdjustmentModal'
import { StatCard } from '@/components/workflow/PayrollStats'
import { usePayrollAdjustments } from '@/components/workflow/payroll-adjustments'
import { currentPeriod, monthLabel, rupiah, signedRupiah, SPECIALIZATION_LABEL } from '@/lib/format'

const dayMonth = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' })

/** MH-16c / FH-15a Detail freelancer on the Rekap Gaji page. */
export default function PayrollDetailPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const period = params.get('period') || currentPeriod()
  const { user } = useAuth()
  const [editing, setEditing] = useState(false)
  const { adjustments, set } = usePayrollAdjustments(period)
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['payroll-detail', id, period], queryFn: () => payrollApi.freelancer(id, period) })

  if (isLoading) return <Page><LoadingState /></Page>
  if (isError || !data) return <Page><ErrorState message="Gagal memuat detail freelancer." onRetry={() => refetch()} /></Page>

  const pending = !data.saved ? adjustments[id] : undefined
  const adjustment = data.saved ? data.summary.adjustment : pending?.amount ?? 0
  const note = data.saved ? data.summary.adjustmentNote : pending?.note ?? null
  const total = data.summary.baseAmount === null ? null : data.summary.baseAmount + adjustment
  const canAdjust = user?.role === 'MANAGEMENT' && !data.saved && data.freelancer.rate !== null && data.works.length > 0
  const spec = data.freelancer.specialization ? SPECIALIZATION_LABEL[data.freelancer.specialization] : 'Freelancer'

  return (
    <Page>
      <PageHeader
        title={data.freelancer.name}
        subtitle={`${spec} · ${data.freelancer.rate === null ? 'Tarif belum diatur' : `Tarif ${rupiah(data.freelancer.rate)} per karya`} · ${monthLabel(period)}`}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/payroll" className="flex items-center gap-1 text-sm text-[#475569] hover:text-[#6C2BD9]">
          <ChevronLeft size={16} /> Rekap Gaji dan Kinerja
        </Link>
        {canAdjust && <Button variant="outline" onClick={() => setEditing(true)}>Sesuaikan Honor</Button>}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1.4fr]">
        <StatCard icon={<CheckCircle2 size={22} />} bg="bg-[#10B981]" value={data.summary.completed} label="Karya selesai" />
        <StatCard icon={<Clock3 size={22} />} bg="bg-[#F59E0B]" value={data.summary.onTimeRate === null ? '—' : `${data.summary.onTimeRate}%`} label="Tepat waktu" />
        <StatCard icon={<FileText size={22} />} bg="bg-[#0284C7]" value={`${data.summary.avgRevisions.toLocaleString('id-ID')} kali`} label="Rata-rata revisi" />
        <StatCard icon={<FileText size={22} />} bg="bg-[#6C2BD9]" value={total === null ? '—' : rupiah(total)} label="Total honor (termasuk penyesuaian)" />
      </div>

      <Card className="p-6">
        <h2 className="font-semibold text-[#1E293B]">Karya Selesai · {monthLabel(period)}</h2>
        {data.works.length === 0 ? (
          <EmptyState title="Belum ada karya selesai pada periode ini" />
        ) : (
          <>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[720px] border-separate border-spacing-0 text-left text-sm">
                <thead>
                  <tr className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    {['Konten', 'Cabang', 'Selesai', 'Revisi', 'Ketepatan', 'Honor'].map((h, i, all) => (
                      <th key={h} className={`bg-[#F8F9FA] px-4 py-3 ${i === 0 ? 'rounded-l-xl' : ''} ${i === all.length - 1 ? 'rounded-r-xl' : ''}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="[&_td]:border-b [&_td]:border-[#E5E7EB] [&_td]:px-4 [&_td]:py-4">
                  {data.works.map((w) => (
                    <tr key={w.taskId}>
                      <td className="font-semibold text-[#1E293B]">{w.title}</td>
                      <td>{w.branch}</td>
                      <td>{dayMonth.format(new Date(w.completedAt))}</td>
                      <td>{w.revisionCount} kali</td>
                      <td>{w.onTime ? <Chip tone="success">Tepat waktu</Chip> : <Chip tone="urgent">Terlambat</Chip>}</td>
                      <td>{w.honor === null ? '—' : rupiah(w.honor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 grid grid-cols-[1fr_auto] gap-y-1 rounded-2xl bg-[#F3EEFD] px-5 py-4 text-sm">
              <span className="text-[#475569]">
                Honor dasar ({data.summary.completed} × {data.freelancer.rate === null ? 'tarif belum diatur' : rupiah(data.freelancer.rate)})
              </span>
              <span className="text-right font-semibold">{data.summary.baseAmount === null ? '—' : rupiah(data.summary.baseAmount)}</span>
              <span className="text-[#475569]">Penyesuaian{note ? ` · ${note}` : ''}</span>
              <span className={`text-right font-semibold ${adjustment > 0 ? 'text-[#047857]' : adjustment < 0 ? 'text-[#E11D48]' : ''}`}>{signedRupiah(adjustment)}</span>
              <span className="font-bold text-[#1E293B]">Total honor</span>
              <span className="text-right font-bold text-[#6C2BD9]">{total === null ? '—' : rupiah(total)}</span>
            </div>
          </>
        )}
      </Card>

      {editing && (
        <AdjustmentModal
          line={{ freelancerName: data.freelancer.name, specialization: data.freelancer.specialization, baseAmount: data.summary.baseAmount }}
          period={period}
          current={pending}
          onClose={() => setEditing(false)}
          onSave={(value) => {
            set(id, value)
            setEditing(false)
          }}
        />
      )}
    </Page>
  )
}
