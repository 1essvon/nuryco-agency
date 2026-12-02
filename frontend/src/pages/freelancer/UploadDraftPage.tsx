import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Circle, Link2, Lock, Send } from 'lucide-react'
import { freelancerPortalService } from '@/services/freelancer-portal.service'
import { portalApi } from '@/services/workflow.service'
import { Button, Card, ErrorState, Field, inputClass, LoadingState, Modal, Page, PageHeader, textareaClass } from '@/components/ui/kit'
import { useToast } from '@/components/ui/toast-context'
import { StatusChip } from '@/components/workflow/TaskBits'
import { errorMessage } from '@/lib/format'
import { checkDraftUrl } from '@/lib/draft-link'

/**
 * FR-04 Upload Terkunci / FR-05 Upload Siap (UC-13). The design shows a file
 * drop zone; per the UML the draft is shared as a link (no file storage), so
 * the link field is the required input. See docs/ALIGNMENT_NOTES.md.
 */
export default function UploadDraftPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const [url, setUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [touched, setTouched] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const { data: task, isLoading, isError, refetch } = useQuery({ queryKey: ['my-task', id], queryFn: () => freelancerPortalService.getTaskById(id) })
  const submit = useMutation({
    mutationFn: () => portalApi.submitDraft(id, url.trim(), notes.trim() || undefined),
    onSuccess: () => {
      toast('Draft terkirim untuk direview.')
      qc.invalidateQueries({ queryKey: ['my-task', id] })
      qc.invalidateQueries({ queryKey: ['my-tasks'] })
      navigate(`/freelancer/tasks/${id}`)
    },
    onError: (e) => {
      setConfirm(false)
      toast(errorMessage(e), 'error')
    },
  })

  if (isLoading) return <Page><LoadingState /></Page>
  if (isError || !task) return <Page><ErrorState message="Tugas tidak ditemukan." onRetry={() => refetch()} /></Page>

  const locked = !!task.takenOverAt || !(task.status === 'IN_PROGRESS' || task.status === 'REVISION')
  const lockReason = task.takenOverAt
    ? 'Tugas sudah dialihkan.'
    : task.status === 'TODO'
      ? 'Mulai kerjakan tugas terlebih dahulu.'
      : task.status === 'REVIEW'
        ? 'Draft sebelumnya masih menunggu review.'
        : 'Tugas sudah selesai.'
  const urlError = checkDraftUrl(url)
  const checks = [
    { ok: !urlError, label: 'Tautan draft valid' },
    { ok: !!url && !urlError, label: 'Tautan dapat dibagikan (pastikan akses "siapa saja dengan link")' },
    { ok: !!notes.trim(), label: 'Catatan terisi (disarankan)' },
  ]

  return (
    <Page>
      <PageHeader back={{ to: `/freelancer/tasks/${id}`, label: 'Detail Tugas' }} title="Upload Draft" subtitle={`${task.title} · ${task.project.branch?.name ?? task.project.name}`} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
        <Card className="flex flex-col gap-5 p-6">
          <h2 className="font-semibold text-[#1E293B]">Berkas Draft</h2>
          {locked ? (
            <div className="flex flex-col items-center gap-3 rounded-[20px] border-2 border-dashed border-[#CBD5E1] bg-[#F8F9FA] px-6 py-14 text-center">
              <Lock className="text-[#94A3B8]" />
              <p className="text-sm font-semibold text-[#475569]">Upload terkunci</p>
              <p className="text-xs text-[#64748B]">{lockReason}</p>
              <Link to={`/freelancer/tasks/${id}`}><Button variant="outline">Kembali ke Detail</Button></Link>
            </div>
          ) : (
            <>
              <div className="flex flex-col items-center gap-2 rounded-[20px] border-2 border-dashed border-[#8B5CF6] bg-[#F5F1FE] px-6 py-10 text-center">
                <Link2 className="text-[#6C2BD9]" />
                <p className="text-sm font-semibold text-[#1E293B]">Tempel tautan Canva, CapCut, atau Google Drive</p>
                <p className="text-xs text-[#64748B]">Pastikan tautan dapat dibuka oleh reviewer.</p>
              </div>
              <Field label="Tautan draft" error={touched && urlError ? urlError : undefined}>
                <input className={inputClass} type="url" value={url} onBlur={() => setTouched(true)} onChange={(e) => setUrl(e.target.value)} placeholder="https://drive.google.com/..." />
              </Field>
              <Field label="Catatan untuk reviewer">
                <textarea className={textareaClass} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="Tulis catatan singkat tentang perubahan draft..." />
              </Field>
              <div className="flex justify-between">
                <Link to={`/freelancer/tasks/${id}`}><Button variant="outline">Batal</Button></Link>
                <Button disabled={!!urlError} onClick={() => { setTouched(true); if (!urlError) setConfirm(true) }}>Kirim Draft</Button>
              </div>
            </>
          )}
        </Card>
        <Card className="flex flex-col gap-4 p-6">
          <h3 className="font-semibold text-[#1E293B]">Status Tugas</h3>
          <StatusChip status={task.status} />
          {!locked &&
            checks.map((c) => (
              <p key={c.label} className="flex items-center gap-2 text-sm text-[#475569]">
                {c.ok ? <CheckCircle2 size={18} className="shrink-0 text-[#10B981]" /> : <Circle size={18} className="shrink-0 text-[#CBD5E1]" />} {c.label}
              </p>
            ))}
          <p className="flex items-center gap-2 rounded-2xl bg-[#F3EEFD] px-4 py-3 text-xs text-[#1E293B]">
            <Send size={16} className="text-[#6C2BD9]" /> Draft dikirim ke Manajer/Founder untuk di-review.
          </p>
        </Card>
      </div>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Kirim draft?"
        description="Status tugas berubah menjadi Menunggu Review."
        width={520}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirm(false)}>Batal</Button>
            <Button loading={submit.isPending} onClick={() => submit.mutate()}>Kirim</Button>
          </>
        }
      />
    </Page>
  )
}
