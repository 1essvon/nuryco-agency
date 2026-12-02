import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Clock3, LifeBuoy, RotateCcw } from 'lucide-react'
import { escalationApi, type Escalation, type EscalationType } from '@/services/workflow.service'
import { Button, Card, EmptyState, ErrorState, Field, LoadingState, Modal, Page, PageHeader, Tabs, textareaClass } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { useToast } from '@/components/ui/toast-context'
import { daysUntil, errorMessage, fmtDate, HELP_CATEGORY_LABEL, timeAgo } from '@/lib/format'
import { DeadlineChip } from '@/components/workflow/TaskBits'

const META: Record<EscalationType, { label: string; icon: React.ReactNode; bg: string }> = {
  HELP_REQUEST: { label: 'Butuh Bantuan', icon: <LifeBuoy size={22} />, bg: 'bg-[#F59E0B]' },
  AT_RISK: { label: 'Berisiko Terlambat', icon: <AlertTriangle size={22} />, bg: 'bg-[#E11D48]' },
  NO_UPDATE: { label: 'Tanpa Pembaruan', icon: <Clock3 size={22} />, bg: 'bg-[#8B5CF6]' },
  REVISION_EXCESS: { label: 'Revisi Berlebih', icon: <RotateCcw size={22} />, bg: 'bg-[#BE123C]' },
}

function describe(e: Escalation) {
  const person = e.helpRequest?.requestedBy.name ?? e.task.assignments[0]?.user.name ?? 'Freelancer'
  switch (e.type) {
    case 'HELP_REQUEST':
      return `${person} meminta bantuan (${HELP_CATEGORY_LABEL[e.helpRequest?.category as keyof typeof HELP_CATEGORY_LABEL] ?? 'Lainnya'}): ${e.helpRequest?.message ?? ''}`
    case 'AT_RISK':
      return `Belum ada draft dan tenggat ${fmtDate(e.task.deadline)}.`
    case 'NO_UPDATE':
      return `Belum ada pembaruan dari ${person}.`
    case 'REVISION_EXCESS':
      return `Sudah direvisi ${e.task.revisionCount} kali (batas 4).`
  }
}

type TabValue = 'ALL' | EscalationType

/** FH-12 Eskalasi: Butuh Bantuan, Berisiko, Tanpa pembaruan, Revisi berlebih (keputusan 3). */
export default function EscalationsPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const [tab, setTab] = useState<TabValue>('ALL')
  const [handling, setHandling] = useState<Escalation | null>(null)
  const [note, setNote] = useState('')
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['escalations', tab],
    queryFn: () => escalationApi.list(tab === 'ALL' ? undefined : tab),
  })
  const resolve = useMutation({
    mutationFn: (v: { id: string; action: 'HANDLE' | 'DISMISS'; note?: string }) => escalationApi.resolve(v.id, v.action, v.note),
    onSuccess: (_d, v) => {
      toast(v.action === 'HANDLE' ? 'Eskalasi ditangani.' : 'Eskalasi diabaikan.')
      setHandling(null)
      setNote('')
      qc.invalidateQueries({ queryKey: ['escalations'] })
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const counts = data?.counts

  return (
    <Page>
      <PageHeader back={{ to: '/reviews', label: 'Review dan Revisi' }} title="Eskalasi" subtitle="Tugas yang butuh bantuan atau berisiko terlambat" />
      <Tabs<TabValue>
        value={tab}
        onChange={setTab}
        items={[
          { value: 'ALL', label: 'Semua' },
          { value: 'HELP_REQUEST', label: 'Butuh Bantuan', count: counts?.HELP_REQUEST },
          { value: 'AT_RISK', label: 'Berisiko', count: counts?.AT_RISK },
          { value: 'NO_UPDATE', label: 'Tanpa pembaruan', count: counts?.NO_UPDATE },
          { value: 'REVISION_EXCESS', label: 'Revisi berlebih', count: counts?.REVISION_EXCESS },
        ]}
      />
      {isLoading && <LoadingState />}
      {isError && <ErrorState message="Gagal memuat eskalasi." onRetry={() => refetch()} />}
      {data?.data.length === 0 && <Card><EmptyState title="Tidak ada eskalasi terbuka" description="Semua tugas berjalan sesuai rencana." /></Card>}
      <div className="flex flex-col gap-4">
        {data?.data.map((e) => (
          <Card key={e.id} className="flex flex-col gap-4 p-5 md:flex-row md:items-center">
            <span className={cx('flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white', META[e.type].bg)}>{META[e.type].icon}</span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                {META[e.type].label}
                {e.task.deadline && <DeadlineChip days={daysUntil(e.task.deadline)} state={daysUntil(e.task.deadline) < 0 ? 'OVERDUE' : daysUntil(e.task.deadline) <= 1 ? 'CRITICAL' : daysUntil(e.task.deadline) <= 3 ? 'NEAR' : 'SAFE'} />}
              </p>
              <Link to={`/tasks/${e.task.id}`} className="text-base font-semibold text-[#1E293B] hover:text-[#6C2BD9]">{e.task.title}</Link>
              <p className="mt-1 text-sm text-[#475569]">{describe(e)}</p>
              <p className="mt-1 text-xs text-[#64748B]">{e.task.project.branch?.name ?? e.task.project.name} · {timeAgo(e.createdAt)}</p>
            </div>
            <div className="flex gap-3">
              <Button onClick={() => setHandling(e)}>Tangani</Button>
              <Button variant="outline" loading={resolve.isPending && resolve.variables?.id === e.id && resolve.variables.action === 'DISMISS'} onClick={() => resolve.mutate({ id: e.id, action: 'DISMISS' })}>
                Abaikan
              </Button>
            </div>
          </Card>
        ))}
      </div>
      <Modal
        open={!!handling}
        onClose={() => setHandling(null)}
        title="Tangani eskalasi"
        description={handling ? `${handling.task.title} — buka detail tugas untuk takeover bila perlu.` : undefined}
        footer={
          <>
            {handling && (
              <Link to={`/tasks/${handling.task.id}`}>
                <Button variant="soft">Buka Detail Tugas</Button>
              </Link>
            )}
            <Button loading={resolve.isPending} onClick={() => handling && resolve.mutate({ id: handling.id, action: 'HANDLE', note: note.trim() || undefined })}>
              Tandai Ditangani
            </Button>
          </>
        }
      >
        <Field label="Catatan / tanggapan (opsional)" hint="Untuk Butuh Bantuan, catatan ini dikirim sebagai tanggapan.">
          <textarea className={textareaClass} value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={1000} />
        </Field>
      </Modal>
    </Page>
  )
}
