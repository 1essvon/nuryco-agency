import { AlertTriangle, Clock3, LifeBuoy, RotateCcw, UserRound } from 'lucide-react'
import { Chip } from '@/components/ui/kit'
import { CONTENT_LABEL, DEADLINE_TONE, hLabel, STATUS_LABEL, STATUS_TONE, type ContentType, type DeadlineState, type TaskStatus } from '@/lib/format'

export function DeadlineChip({ days, state }: { days: number | null; state: DeadlineState }) {
  const label = hLabel(days)
  if (!label) return null
  return (
    <Chip tone={DEADLINE_TONE[state]} icon={state === 'CRITICAL' || state === 'OVERDUE' ? <AlertTriangle size={13} /> : <Clock3 size={13} />}>
      {label}
    </Chip>
  )
}

export function StatusChip({ status }: { status: TaskStatus }) {
  return <Chip tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Chip>
}

export function ContentChip({ type }: { type: ContentType | null }) {
  return <Chip tone="neutral">{type ? CONTENT_LABEL[type] : 'Konten'}</Chip>
}

export function FlagChips({
  flags,
}: {
  flags: { helpOpen?: boolean; takenOver?: boolean; needsRevision?: boolean; revisionExcess?: boolean; noUpdate?: boolean }
}) {
  return (
    <>
      {flags.helpOpen && (
        <Chip tone="urgent" icon={<LifeBuoy size={13} />}>
          Butuh Bantuan
        </Chip>
      )}
      {flags.needsRevision && (
        <Chip tone="warning" icon={<RotateCcw size={13} />}>
          Perlu revisi
        </Chip>
      )}
      {flags.revisionExcess && <Chip tone="urgent">Revisi &gt; 4</Chip>}
      {flags.noUpdate && (
        <Chip tone="draft" icon={<Clock3 size={13} />}>
          Tanpa pembaruan
        </Chip>
      )}
      {flags.takenOver && (
        <Chip tone="primary" icon={<UserRound size={13} />}>
          Diambil alih
        </Chip>
      )}
    </>
  )
}
