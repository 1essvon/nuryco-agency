import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Sparkles } from 'lucide-react'
import { settingsApi, type SystemSettings } from '@/services/workflow.service'
import { Button, Card, ErrorState, Field, inputClass, LoadingState, Page, PageHeader } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { useToast } from '@/components/ui/toast-context'
import { errorMessage } from '@/lib/format'

type ToggleKey = 'reminderH7Enabled' | 'reminderH3Enabled' | 'escalationH1Enabled' | 'noUpdateDetection' | 'latePostingWarning' | 'dailyEmailDigest'

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('relative h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-[#6C2BD9]' : 'bg-[#E5E7EB]')}
    >
      <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
    </button>
  )
}

/** FH-16 Aturan Sistem (Founder only). H-7 toggle added per keputusan konflik 2. */
export default function RulesPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['settings'], queryFn: settingsApi.get })
  const [edits, setEdits] = useState<Partial<SystemSettings>>({})
  const draft: SystemSettings | null = data ? { ...data, ...edits } : null
  const setDraft = (next: SystemSettings) => setEdits(next)
  const save = useMutation({
    mutationFn: () => settingsApi.save(draft!),
    onSuccess: () => {
      setEdits({})
      toast('Aturan sistem disimpan.')
      qc.invalidateQueries({ queryKey: ['settings'] })
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })

  const toggles: Array<[ToggleKey, string, string]> = draft
    ? [
        ['reminderH7Enabled', 'Pengingat tenggat H-7', 'Kirim notifikasi ke freelancer tujuh hari sebelum tenggat.'],
        ['reminderH3Enabled', 'Pengingat tenggat H-3', 'Kirim notifikasi ke freelancer tiga hari sebelum tenggat.'],
        ['escalationH1Enabled', 'Eskalasi otomatis H-1', 'Tandai tugas Kritis dan beri tahu Founder.'],
        ['noUpdateDetection', 'Deteksi tanpa pembaruan', `Tandai tugas tanpa aktivitas selama ${draft.noUpdateDays} hari.`],
        ['latePostingWarning', 'Peringatan posting terlambat', 'Beri tanda saat jadwal posting terlewat.'],
        ['dailyEmailDigest', 'Ringkasan email harian', 'Kirim rekap tugas ke email setiap pagi. (Pengiriman email belum aktif.)'],
      ]
    : []

  return (
    <Page>
      <PageHeader
        title="Aturan Sistem"
        subtitle="Atur pengingat dan eskalasi otomatis"
        actions={<Button loading={save.isPending} disabled={!draft} onClick={() => save.mutate()}>Simpan Perubahan</Button>}
      />
      {isLoading && <LoadingState />}
      {isError && <ErrorState message="Gagal memuat aturan." onRetry={() => refetch()} />}
      {draft && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
          <Card className="p-6">
            <h2 className="font-semibold text-[#1E293B]">Pengingat dan Eskalasi</h2>
            <ul className="mt-2 divide-y divide-[#E5E7EB]">
              {toggles.map(([key, title, desc]) => (
                <li key={key} className="flex items-center justify-between gap-4 py-4">
                  <span>
                    <span className="block text-sm font-semibold text-[#1E293B]">{title}</span>
                    <span className="block text-xs text-[#64748B]">{desc}</span>
                  </span>
                  <Toggle label={title} checked={draft[key]} onChange={(v) => setDraft({ ...draft, [key]: v })} />
                </li>
              ))}
            </ul>
          </Card>
          <Card className="flex flex-col gap-4 p-6">
            <h2 className="font-semibold text-[#1E293B]">Ambang Status</h2>
            {(
              [
                ['nearDeadlineDays', 'Mendekati (hari sebelum tenggat)', 1],
                ['criticalDeadlineDays', 'Kritis (hari sebelum tenggat)', 0],
                ['noUpdateDays', 'Tanpa pembaruan (hari)', 1],
              ] as const
            ).map(([key, label, min]) => (
              <Field key={key} label={label}>
                <input type="number" min={min} max={60} className={inputClass} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: Number(e.target.value) })} />
              </Field>
            ))}
            <p className="flex items-start gap-2 rounded-2xl bg-[#F3EEFD] px-4 py-3 text-xs font-medium text-[#1E293B]">
              <Sparkles size={16} className="shrink-0 text-[#6C2BD9]" /> Perubahan berlaku untuk semua cabang.
            </p>
          </Card>
        </div>
      )}
    </Page>
  )
}
