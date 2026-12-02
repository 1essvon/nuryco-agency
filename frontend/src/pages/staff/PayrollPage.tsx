import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Clock3, FileText, UserRound } from 'lucide-react'
import { useAuth } from '@/contexts/useAuth'
import { downloadBlob, payrollApi, type PayrollLine } from '@/services/workflow.service'
import { Avatar, Button, Card, Chip, EmptyState, ErrorState, LoadingState, Page, PageHeader } from '@/components/ui/kit'
import { useToast } from '@/components/ui/toast-context'
import ReportTabs from '@/components/workflow/ReportTabs'
import SelectMenu from '@/components/ui/SelectMenu'
import AdjustmentModal from '@/components/workflow/AdjustmentModal'
import { StatCard } from '@/components/workflow/PayrollStats'
import { usePayrollAdjustments } from '@/components/workflow/payroll-adjustments'
import { cx } from '@/lib/cx'
import { currentPeriod, errorMessage, fmtDate, monthLabel, recentPeriods, ROLE_LABEL, rupiah, signedRupiah, SPECIALIZATION_LABEL } from '@/lib/format'

/**
 * UC-19 Rekap Gaji dan Kinerja — MH-16 (Manajer: hitung, sesuaikan, simpan)
 * and FH-15 (Founder: hanya lihat). A saved month is final.
 */
export default function PayrollPage() {
  const { user } = useAuth()
  const isManager = user?.role === 'MANAGEMENT'
  const qc = useQueryClient()
  const toast = useToast()
  const [period, setPeriod] = useState(currentPeriod)
  const [editing, setEditing] = useState<PayrollLine | null>(null)
  const { adjustments, set, clear } = usePayrollAdjustments(period)
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['payroll', period], queryFn: () => payrollApi.get(period) })

  const saved = data?.saved ?? null
  const draft = !saved
  // Unsaved: apply the Manager's pending adjustments on top of the live recap.
  const lines = (data?.lines ?? []).map((l) => {
    if (!draft) return l
    const adj = adjustments[l.freelancerId]
    const adjustment = adj?.amount ?? 0
    return { ...l, adjustment, adjustmentNote: adj?.note ?? null, total: l.baseAmount === null ? null : l.baseAmount + adjustment }
  })
  const missing = (data?.missingRates.length ?? 0) > 0
  const totalAdjustment = lines.reduce((s, l) => s + l.adjustment, 0)
  const total = missing ? null : lines.reduce((s, l) => s + (l.total ?? 0), 0)
  const canSave = isManager && draft && !missing && lines.length > 0

  const save = useMutation({
    mutationFn: () => payrollApi.save(period, adjustments),
    onSuccess: () => {
      toast(`Rekap ${monthLabel(period)} tersimpan`)
      clear()
      qc.invalidateQueries({ queryKey: ['payroll', period] })
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const download = useMutation({
    mutationFn: () => payrollApi.exportCsv(period),
    onSuccess: (blob) => downloadBlob(blob, `rekap-gaji-${period}.csv`),
    onError: (e) => toast(errorMessage(e), 'error'),
  })

  return (
    <Page>
      <PageHeader title="Rekap Gaji dan Kinerja" subtitle="Honorarium freelancer dari karya selesai per periode" />
      <ReportTabs />

      <div className="flex flex-wrap items-center gap-3">
        <SelectMenu
          label="Periode"
          heading="Pilih bulan"
          value={period}
          onChange={setPeriod}
          options={recentPeriods().map((p) => ({ value: p, label: monthLabel(p) }))}
        />
        {data && saved && <Chip tone="success">Tersimpan · {fmtDate(saved.createdAt)}</Chip>}
        {data && saved && (
          <span className="text-xs text-[#64748B]">
            Disusun oleh {saved.createdBy.name} ({ROLE_LABEL[saved.createdBy.role ?? 'MANAGEMENT']})
          </span>
        )}
        {data && draft && lines.length > 0 && !missing && <Chip tone="warning">Belum disimpan</Chip>}
        <div data-print-hide className="ml-auto flex gap-3">
          {draft ? (
            <Button variant="outline" disabled title="Simpan rekap terlebih dahulu" className="border-[#CBD5E1] text-[#CBD5E1] opacity-100">Unduh Rekap</Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => window.print()}>PDF</Button>
              <Button loading={download.isPending} onClick={() => download.mutate()}>Unduh Rekap</Button>
            </>
          )}
          {isManager && draft && (
            <Button loading={save.isPending} disabled={!canSave} className={canSave ? undefined : "bg-[#CBD5E1] shadow-none opacity-100"} onClick={() => save.mutate()}>Simpan Rekap</Button>
          )}
        </div>
      </div>

      {missing && (
        <div className="flex items-start gap-4 rounded-2xl border-[1.5px] border-[#F59E0B]/60 bg-[#FEF3C7] px-5 py-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F59E0B] font-bold text-white">!</span>
          <div className="text-sm">
            <p className="font-semibold text-[#B45309]">Ketentuan honorarium belum diatur</p>
            <p className="text-[#B45309]">
              Tarif per karya freelancer belum diisi ({data?.missingRates.join(', ')}).{' '}
              {user?.role === 'FOUNDER' ? (
                <>Atur di <Link to="/users" className="font-semibold underline">Pengaturan, Pengguna</Link>, lalu hitung ulang.</>
              ) : (
                'Minta Founder mengaturnya di Pengaturan, Pengguna, lalu hitung ulang.'
              )}
            </p>
          </div>
        </div>
      )}

      {isLoading && <LoadingState label="Menghitung rekap..." />}
      {isError && <ErrorState message="Gagal memuat rekap gaji." onRetry={() => refetch()} />}

      {data && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <StatCard icon={<FileText size={22} />} bg="bg-[#6C2BD9]" value={total === null ? '—' : rupiah(total)} label={total === null ? 'Honor belum dapat dihitung' : 'Total honor periode ini'} />
          <StatCard icon={<CheckCircle2 size={22} />} bg="bg-[#10B981]" value={data.totals.completed} label="Karya selesai" />
          <StatCard icon={<UserRound size={22} />} bg="bg-[#0284C7]" value={data.totals.freelancers} label="Freelancer dinilai" />
          <StatCard icon={<Clock3 size={22} />} bg="bg-[#F59E0B]" value={data.totals.onTimeRate === null ? '—' : `${data.totals.onTimeRate}%`} label="Tepat waktu" />
        </div>
      )}

      {data && (
        <Card className="p-6">
          <h2 className="font-semibold text-[#1E293B]">Rekap per Freelancer · {monthLabel(period)}</h2>
          {lines.length === 0 ? (
            <EmptyState title={`Belum ada karya selesai pada ${monthLabel(period)}`} description="Rekap terisi otomatis saat ada tugas berstatus Selesai. Pilih periode lain untuk melihat rekap." />
          ) : (
            <>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[920px] border-separate border-spacing-0 text-left text-sm">
                  <thead>
                    <tr className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                      {['Freelancer', 'Karya selesai', 'Tepat waktu', 'Tarif/karya', 'Honor dasar', 'Penyesuaian', 'Total honor', 'Aksi'].map((h, i, all) => (
                        <th key={h} className={cx('whitespace-nowrap bg-[#F8F9FA] px-4 py-3', i === 0 && 'rounded-l-xl', i === all.length - 1 && 'rounded-r-xl')}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="[&_td]:border-b [&_td]:border-[#E5E7EB] [&_td]:px-4 [&_td]:py-4">
                    {lines.map((l) => (
                      <tr key={l.freelancerId}>
                        <td>
                          <span className="flex items-center gap-3">
                            <Avatar name={l.freelancerName} size={36} />
                            <span>
                              <span className="block font-semibold text-[#1E293B]">{l.freelancerName}</span>
                              <span className="block text-xs text-[#64748B]">{l.specialization ? SPECIALIZATION_LABEL[l.specialization] : 'Freelancer'}</span>
                            </span>
                          </span>
                        </td>
                        <td>{l.completedCount}</td>
                        <td>{l.onTimeRate}%</td>
                        <td>{l.rate === null ? <span className="font-semibold text-[#E11D48]">Belum diatur</span> : rupiah(l.rate)}</td>
                        <td>{l.baseAmount === null ? '—' : rupiah(l.baseAmount)}</td>
                        <td title={l.adjustmentNote ?? undefined} className={cx('font-semibold', l.adjustment > 0 && 'text-[#047857]', l.adjustment < 0 && 'text-[#E11D48]')}>
                          {l.rate === null ? '—' : signedRupiah(l.adjustment)}
                        </td>
                        <td className="font-bold text-[#1E293B]">{l.total === null ? '—' : rupiah(l.total)}</td>
                        <td>
                          <span className="flex gap-4 font-semibold text-[#6C2BD9]">
                            <Link to={`/payroll/${l.freelancerId}?period=${period}`}>Detail</Link>
                            {isManager && draft && l.rate !== null && (
                              <button type="button" onClick={() => setEditing(l)}>Sesuaikan</button>
                            )}
                          </span>
                        </td>
                      </tr>
                    ))}
                    <tr className="font-bold [&_td]:border-0 [&_td]:bg-[#F3EEFD]">
                      <td className="rounded-l-xl">Total</td>
                      <td>{data.totals.completed}</td>
                      <td>{data.totals.onTimeRate === null ? '—' : `${data.totals.onTimeRate}%`}</td>
                      <td />
                      <td>{missing ? '—' : rupiah(lines.reduce((s, l) => s + (l.baseAmount ?? 0), 0))}</td>
                      <td className={cx(totalAdjustment > 0 && 'text-[#047857]', totalAdjustment < 0 && 'text-[#E11D48]')}>{missing ? '' : signedRupiah(totalAdjustment)}</td>
                      <td className="text-[#6C2BD9]">{total === null ? '—' : rupiah(total)}</td>
                      <td className="rounded-r-xl" />
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-4 text-xs text-[#64748B]">
                Honor dasar = karya selesai × tarif per karya.{' '}
                {isManager && draft
                  ? 'Penyesuaian dapat ditambah atau dikurangi dengan catatan. Rekap belum tersimpan sampai tombol Simpan Rekap ditekan.'
                  : 'Penyesuaian diinput oleh Manajer beserta catatannya.'}
              </p>
            </>
          )}
        </Card>
      )}

      {editing && (
        <AdjustmentModal
          line={editing}
          period={period}
          current={adjustments[editing.freelancerId]}
          onClose={() => setEditing(null)}
          onSave={(value) => {
            set(editing.freelancerId, value)
            setEditing(null)
          }}
        />
      )}
    </Page>
  )
}
