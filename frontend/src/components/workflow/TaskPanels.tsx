import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCircle2, ExternalLink, MessageSquare, PlayCircle, PlusCircle, RotateCcw, Upload, UserRound } from 'lucide-react'
import { taskApi, type TaskDetail } from '@/services/workflow.service'
import { Avatar, Button, EmptyState, textareaClass } from '@/components/ui/kit'
import { useToast } from '@/components/ui/toast-context'
import { errorMessage, fmtDateTime, STATUS_LABEL } from '@/lib/format'
import { getSafeExternalUrl as safeExternalUrl } from '@/lib/safe-url'

export function DraftPanel({ task }: { task: TaskDetail }) {
  const latest = task.submissions[0]
  if (!latest) return <EmptyState title="Belum ada draft" description="Draft akan muncul setelah freelancer mengunggah tautan." />
  const href = safeExternalUrl(latest.fileUrl)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-48 flex-col justify-between rounded-[20px] bg-[#EDE9FE] p-5">
        <div className="flex justify-end">
          {href ? (
            <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#6C2BD9]">
              <ExternalLink size={14} /> Buka draft
            </a>
          ) : (
            <span className="text-xs text-[#BE123C]">Tautan tidak valid</span>
          )}
        </div>
        <p className="text-xs font-medium text-[#6C2BD9]">
          Draft v{task.submissions.length} · diunggah {fmtDateTime(latest.submittedAt)} · {latest.submittedBy.name}
        </p>
      </div>
      <div>
        <p className="text-sm font-semibold text-[#1E293B]">Catatan dari freelancer</p>
        <p className="mt-2 rounded-2xl bg-[#F8F9FA] p-4 text-sm text-[#475569]">{latest.notes || 'Tidak ada catatan.'}</p>
      </div>
      {latest.revisions.length > 0 && (
        <div>
          <p className="text-sm font-semibold text-[#1E293B]">Catatan revisi</p>
          {latest.revisions.map((r) => (
            <p key={r.id} className="mt-2 rounded-2xl bg-[#FEF3C7] p-4 text-sm text-[#92400E]">
              {r.notes} <span className="block text-xs text-[#B45309]">— {r.reviewer.name}, {fmtDateTime(r.createdAt)}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

export function BriefPanel({ task }: { task: TaskDetail }) {
  if (!task.brief) return <EmptyState title="Tugas ini belum terhubung ke brief" description={task.description ?? undefined} />
  return (
    <div>
      <p className="text-sm font-semibold text-[#1E293B]">{task.brief.title}</p>
      <p className="mt-2 whitespace-pre-wrap rounded-2xl bg-[#F8F9FA] p-4 text-sm text-[#475569]">{task.brief.content}</p>
    </div>
  )
}

export function CommentsPanel({ task }: { task: TaskDetail }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [text, setText] = useState('')
  const add = useMutation({
    mutationFn: () => taskApi.addComment(task.id, text.trim()),
    onSuccess: () => {
      setText('')
      qc.invalidateQueries({ queryKey: ['task', task.id] })
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  return (
    <div className="flex flex-col gap-4">
      {task.comments.length === 0 && <p className="text-sm text-[#64748B]">Belum ada komentar.</p>}
      {task.comments.map((c) => (
        <div key={c.id} className="flex gap-3">
          <Avatar name={c.author.name} size={32} />
          <div className="flex-1 rounded-2xl bg-[#F8F9FA] px-4 py-3">
            <p className="text-xs font-semibold text-[#1E293B]">
              {c.author.name} <span className="font-normal text-[#64748B]">· {fmtDateTime(c.createdAt)}</span>
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-[#475569]">{c.content}</p>
          </div>
        </div>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim()) add.mutate()
        }}
        className="flex flex-col gap-2"
      >
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Tulis komentar..." aria-label="Komentar" className={textareaClass} maxLength={2000} />
        <div className="flex justify-end">
          <Button type="submit" loading={add.isPending} disabled={!text.trim()}>
            <MessageSquare size={16} /> Kirim
          </Button>
        </div>
      </form>
    </div>
  )
}

export function TakeoverLogPanel({ task }: { task: TaskDetail }) {
  if (task.takeovers.length === 0) return <p className="text-sm text-[#64748B]">Belum ada pengalihan untuk tugas ini.</p>
  return (
    <ol className="flex flex-col gap-3">
      {task.takeovers.map((t) => (
        <li key={t.id} className="rounded-2xl bg-[#F8F9FA] p-4 text-sm">
          <p className="font-semibold text-[#1E293B]">
            {t.fromUser?.name ?? 'Penanggung jawab sebelumnya'} → {t.targetUser.name}
          </p>
          <p className="mt-1 text-[#475569]">Alasan: {t.reason}</p>
          <p className="mt-1 text-xs text-[#64748B]">
            oleh {t.requestedBy.name} · {fmtDateTime(t.createdAt)}
          </p>
        </li>
      ))}
    </ol>
  )
}

const ACTIVITY_ICON = {
  COMPLETED: <CheckCircle2 size={14} />,
  REVIEW: <Upload size={14} />,
  REVISION: <RotateCcw size={14} />,
  IN_PROGRESS: <PlayCircle size={14} />,
  TODO: <PlusCircle size={14} />,
} as const

export function ActivityTimeline({ task }: { task: TaskDetail }) {
  type Item = { at: string; title: string; who: string; icon: React.ReactNode; color: string }
  const items: Item[] = [
    ...task.statusHistory.map((h) => ({
      at: h.changedAt,
      title: h.note ?? `Status: ${STATUS_LABEL[h.toStatus]}`,
      who: h.changedBy?.name ?? 'Sistem',
      icon: ACTIVITY_ICON[h.toStatus],
      color: h.toStatus === 'COMPLETED' || h.toStatus === 'TODO' ? 'bg-[#10B981]' : h.toStatus === 'REVISION' ? 'bg-[#F59E0B]' : h.toStatus === 'IN_PROGRESS' ? 'bg-[#0284C7]' : 'bg-[#6C2BD9]',
    })),
    ...task.takeovers.map((t) => ({ at: t.createdAt, title: `Diambil alih ${t.targetUser.name}`, who: t.requestedBy.name, icon: <UserRound size={14} />, color: 'bg-[#6C2BD9]' })),
    // UC-10: notifications about this task are part of its history.
    ...(task.notifications ?? []).map((n) => ({ at: n.createdAt, title: `Notifikasi: ${n.title}`, who: `ke ${n.user.name}`, icon: <Bell size={14} />, color: 'bg-[#94A3B8]' })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

  return (
    <ol className="relative flex flex-col gap-5 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-[#E5E7EB]">
      {items.map((i, idx) => (
        <li key={idx} className="relative flex gap-3">
          <span className={`z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white ${i.color}`}>{i.icon}</span>
          <span>
            <span className="block text-sm font-semibold text-[#1E293B]">{i.title}</span>
            <span className="block text-xs text-[#64748B]">
              {i.who} · {fmtDateTime(i.at)}
            </span>
          </span>
        </li>
      ))}
      {items.length === 0 && <li className="text-sm text-[#64748B]">Belum ada aktivitas.</li>}
    </ol>
  )
}
