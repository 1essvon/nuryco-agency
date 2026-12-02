import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Download } from 'lucide-react'
import { downloadBlob, payrollApi } from '@/services/workflow.service'
import { Button, Card, ErrorState, Field, inputClass, LoadingState, Page, PageHeader, Table, textareaClass } from '@/components/ui/kit'
import { useToast } from '@/components/ui/toast-context'
import { PeriodSelect } from '@/components/workflow/PeriodSelect'
import { periodRange } from '@/lib/period'
import { CONTENT_LABEL, errorMessage, fmtDate, rupiah, type ContentType } from '@/lib/format'

/**
 * UC-19 Rekap Gaji dan Kinerja. No Figma screen exists: built with the same
 * components, colours and typography as Laporan Progres (FH-13). See
 * docs/ALIGNMENT_NOTES.md ("tanpa desain Figma, perlu ditinjau").
 */
export default function PayrollPage() {
  const toast = useToast()
  const qc = useQueryClient()
  const [range, setRange] = useState(() => periodRange('month'))
  const [adjustmentState, setAdjustmentState] = useState<{ range: string; values: Record<string, { amount: string; note: string }> }>({ range: '', values: {} })
  const rangeKey = `${range.from}|${range.to}`
  // Adjustments belong to one period; switching period starts from empty.
  const adjustments = adjustmentState.range === rangeKey ? adjustmentState.values : {}
  const setAdjustments = (values: Record<string, { amount: string; note: string }>) => setAdjustmentState({ range: rangeKey, values })
  const [notes, setNotes] = useState('')
  const rates = useQuery({ queryKey: ['payroll', 'rates'], queryFn: payrollApi.rates })
  const [rateEdits, setRateEdits] = useState<Record<string, string>>({})
  const rateDraft: Record<string, string> = {
    ...Object.fromEntries((rates.data ?? []).map((r) => [r.contentType, r.amount === null ? '' : String(r.amount)])),
    ...rateEdits,
  }
  const setRateDraft = (next: Record<string, string>) => setRateEdits(next)
  const preview = useQuery({ queryKey: ['payroll', 'preview', range], queryFn: () => payrollApi.preview(range.from, range.to) })
  const recaps = useQuery({ queryKey: ['payroll', 'recaps'], queryFn: payrollApi.recaps })


  const saveRates = useMutation({
    mutationFn: () =>
      payrollApi.saveRates(
        Object.entries(rateDraft)
          .filter(([, v]) => v !== '')
          .map(([contentType, v]) => ({ contentType: contentType as ContentType, amount: Number(v) })),
      ),
    onSuccess: () => {
      toast('Tarif disimpan.')
      qc.invalidateQueries({ queryKey: ['payroll'] })
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const saveRecap = useMutation({
    mutationFn: () =>
      payrollApi.save({
        from: range.from,
        to: range.to,
        notes: notes.trim() || undefined,
        adjustments: Object.entries(adjustments)
          .filter(([, a]) => a.amount !== '' && Number(a.amount) !== 0)
          .map(([freelancerId, a]) => ({ freelancerId, amount: Number(a.amount), note: a.note.trim() || undefined })),
      }),
    onSuccess: () => {
      toast('Rekap gaji disimpan.')
      qc.invalidateQueries({ queryKey: ['payroll', 'recaps'] })
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const exportRecap = useMutation({
    mutationFn: (id: string) => payrollApi.exportCsv(id),
    onSuccess: (blob, id) => downloadBlob(blob, `rekap-gaji-${id.slice(0, 8)}.csv`),
    onError: (e) => toast(errorMessage(e), 'error'),
  })

  const lines = preview.data?.lines ?? []
  const adj = (id: string) => Number(adjustments[id]?.amount || 0)
  const grandTotal = lines.reduce((sum, l) => sum + l.baseAmount + adj(l.freelancerId), 0)

  return (
    <Page>
      <PageHeader
        title="Rekap Gaji dan Kinerja"
        subtitle="Karya selesai per freelancer × tarif per jenis karya"
        actions={<Button loading={saveRecap.isPending} disabled={lines.length === 0} onClick={() => saveRecap.mutate()}>Simpan Rekap</Button>}
      />
      <PeriodSelect onChange={setRange} />

      <Card className="p-6">
        <h2 className="font-semibold text-[#1E293B]">Tarif per jenis karya</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {(['SCRIPT', 'DESIGN', 'VIDEO', 'PHOTO'] as ContentType[]).map((t) => (
            <Field key={t} label={CONTENT_LABEL[t]}>
              <input type="number" min={0} step={1000} className={inputClass} value={rateDraft[t] ?? ''} placeholder="Belum diatur" onChange={(e) => setRateDraft({ ...rateDraft, [t]: e.target.value })} />
            </Field>
          ))}
        </div>
        <div className="mt-4 flex justify-end">
          <Button variant="outline" loading={saveRates.isPending} onClick={() => saveRates.mutate()}>Simpan Tarif</Button>
        </div>
      </Card>

      {preview.data?.warning && (
        <p className="flex items-center gap-2 rounded-2xl bg-[#FEF3C7] px-4 py-3 text-sm font-medium text-[#B45309]">
          <AlertTriangle size={18} /> {preview.data.warning}
        </p>
      )}

      <Card className="p-6">
        <h2 className="mb-4 font-semibold text-[#1E293B]">Rekap periode</h2>
        {preview.isLoading && <LoadingState />}
        {preview.isError && <ErrorState message="Gagal menghitung rekap." onRetry={() => preview.refetch()} />}
        {preview.data && lines.length === 0 && <p className="text-sm text-[#64748B]">Tidak ada karya selesai pada periode ini.</p>}
        {lines.length > 0 && (
          <Table head={['Freelancer', 'Karya selesai', 'Rincian', 'Tepat waktu', 'Rata-rata revisi', 'Honor dasar', 'Penyesuaian', 'Catatan', 'Total']}>
            {lines.map((l) => (
              <tr key={l.freelancerId}>
                <td className="font-semibold">{l.freelancerName}</td>
                <td>{l.completedCount}</td>
                <td className="text-xs">
                  {Object.entries(l.breakdown).map(([k, v]) => `${CONTENT_LABEL[k as ContentType] ?? 'Tanpa jenis'} ${v}`).join(', ')}
                </td>
                <td>{l.onTimeCount}</td>
                <td>{l.avgRevisions.toLocaleString('id-ID')}</td>
                <td>{rupiah(l.baseAmount)}</td>
                <td>
                  <input
                    type="number"
                    step={1000}
                    aria-label={`Penyesuaian ${l.freelancerName}`}
                    className={`${inputClass} h-9 w-32`}
                    value={adjustments[l.freelancerId]?.amount ?? ''}
                    onChange={(e) => setAdjustments({ ...adjustments, [l.freelancerId]: { note: adjustments[l.freelancerId]?.note ?? '', amount: e.target.value } })}
                  />
                </td>
                <td>
                  <input
                    aria-label={`Catatan penyesuaian ${l.freelancerName}`}
                    className={`${inputClass} h-9 w-40`}
                    placeholder={adj(l.freelancerId) ? 'Wajib diisi' : ''}
                    value={adjustments[l.freelancerId]?.note ?? ''}
                    onChange={(e) => setAdjustments({ ...adjustments, [l.freelancerId]: { amount: adjustments[l.freelancerId]?.amount ?? '', note: e.target.value } })}
                  />
                </td>
                <td className="font-semibold">{rupiah(l.baseAmount + adj(l.freelancerId))}</td>
              </tr>
            ))}
          </Table>
        )}
        {lines.length > 0 && (
          <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <Field label="Catatan rekap (opsional)">
              <textarea className={`${textareaClass} md:w-96`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
            </Field>
            <p className="text-lg font-bold text-[#1E293B]">Total: {rupiah(grandTotal)}</p>
          </div>
        )}
      </Card>

      <Card className="p-6">
        <h2 className="mb-4 font-semibold text-[#1E293B]">Rekap tersimpan</h2>
        {recaps.data?.length === 0 && <p className="text-sm text-[#64748B]">Belum ada rekap tersimpan.</p>}
        {!!recaps.data?.length && (
          <Table head={['Periode', 'Total', 'Disimpan oleh', 'Tanggal', '']}>
            {recaps.data.map((r) => (
              <tr key={r.id}>
                <td>{fmtDate(r.periodStart)} – {fmtDate(r.periodEnd)}</td>
                <td className="font-semibold">{rupiah(Number(r.total))}</td>
                <td>{r.createdBy.name}</td>
                <td>{fmtDate(r.createdAt)}</td>
                <td>
                  <Button variant="soft" className="h-9" onClick={() => exportRecap.mutate(r.id)}>
                    <Download size={14} /> Ekspor CSV
                  </Button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </Page>
  )
}
