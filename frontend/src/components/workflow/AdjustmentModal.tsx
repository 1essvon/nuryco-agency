import { useState } from 'react'
import { Button, Field, inputClass, Modal, textareaClass } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { monthLabel, rupiah, SPECIALIZATION_LABEL } from '@/lib/format'
import type { PayrollAdjustment, PayrollLine } from '@/services/workflow.service'

/** MH-16a Penyesuaian honor (bonus / potongan dengan catatan wajib). */
export default function AdjustmentModal({
  line,
  period,
  current,
  onClose,
  onSave,
}: {
  line: Pick<PayrollLine, 'freelancerName' | 'specialization' | 'baseAmount'>
  period: string
  current?: PayrollAdjustment
  onClose: () => void
  onSave: (value: PayrollAdjustment | null) => void
}) {
  const [kind, setKind] = useState<'plus' | 'minus'>(current && current.amount < 0 ? 'minus' : 'plus')
  const [amount, setAmount] = useState(current ? String(Math.abs(current.amount)) : '')
  const [note, setNote] = useState(current?.note ?? '')
  const value = Number(amount.replace(/\D/g, '')) || 0
  const signed = kind === 'plus' ? value : -value
  const base = line.baseAmount ?? 0
  const invalid = value > 0 && !note.trim()

  return (
    <Modal
      open
      onClose={onClose}
      title="Penyesuaian honor"
      description={`${line.freelancerName} · ${line.specialization ? SPECIALIZATION_LABEL[line.specialization] : 'Freelancer'} · ${monthLabel(period)}`}
      footer={
        <div className="grid w-full grid-cols-2 gap-3">
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button disabled={invalid} onClick={() => onSave(value ? { amount: signed, note: note.trim() } : null)}>Simpan Penyesuaian</Button>
        </div>
      }
    >
      <div>
        <p className="mb-2 text-sm font-semibold text-[#1E293B]">Jenis penyesuaian</p>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ['plus', 'Tambah (bonus)'],
              ['minus', 'Kurangi (potongan)'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={cx('h-11 rounded-xl text-sm font-semibold', kind === k ? 'border-2 border-[#6C2BD9] bg-[#F3EEFD] text-[#6C2BD9]' : 'border border-[#E5E7EB] bg-[#F8F9FA] text-[#475569]')}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <Field label="Nominal">
        <input className={inputClass} inputMode="numeric" value={value ? `Rp ${value.toLocaleString('id-ID')}` : ''} placeholder="Rp 0" onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label="Catatan" error={invalid ? 'Catatan wajib diisi' : undefined}>
        <textarea className={cx(textareaClass, 'min-h-16')} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: bonus kejar tayang" />
      </Field>
      <p className="rounded-xl bg-[#F3EEFD] px-4 py-3 text-sm font-semibold text-[#6C2BD9]">
        Honor dasar {rupiah(base)} {signed >= 0 ? '+' : '−'} {rupiah(Math.abs(signed))} = {rupiah(base + signed)}
      </p>
    </Modal>
  )
}
