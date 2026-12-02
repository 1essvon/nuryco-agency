import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ExternalLink, LifeBuoy, Lock, Play, Upload } from 'lucide-react'
import { freelancerPortalService } from '@/services/freelancer-portal.service'
import { portalApi, taskApi } from '@/services/workflow.service'
import { Avatar, Button, Card, Chip, ErrorState, Field, inputClass, LoadingState, Modal, Page, PageHeader, Tabs, textareaClass } from '@/components/ui/kit'
import { useToast } from '@/components/ui/toast-context'
import { StatusChip } from '@/components/workflow/TaskBits'
import { CONTENT_LABEL, dueWithinDays, errorMessage, fmtDate, fmtDateTime, HELP_CATEGORY_LABEL } from '@/lib/format'
import { getSafeExternalUrl } from '@/lib/safe-url'

type Tab = 'brief' | 'revisions' | 'comments'

/** FR-03 Detail Tugas Produksi (UC-09 status, UC-11 Butuh Bantuan). */
export default function ProductionTaskPage() {
  const { id = '' } = useParams()
  const qc = useQueryClient()
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('brief')
  const [helpOpen, setHelpOpen] = useState(false)
  const [help, setHelp] = useState({ category: 'MATERIAL', message: '' })
  const [comment, setComment] = useState('')
  const { data: task, isLoading, isError, refetch } = useQuery({ queryKey: ['my-task', id], queryFn: () => freelancerPortalService.getTaskById(id) })
  const comments = useQuery({ queryKey: ['comments', id], queryFn: () => taskApi.comments(id), enabled: tab === 'comments' })
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['my-task', id] })
    qc.invalidateQueries({ queryKey: ['my-tasks'] })
  }

  const setStatus = useMutation({
    mutationFn: (status: 'IN_PROGRESS' | 'TODO') => portalApi.setStatus(id, status),
    onSuccess: () => {
      toast('Status tugas diperbarui.')
      refresh()
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const sendHelp = useMutation({
    mutationFn: () => portalApi.requestHelp(id, help.category, help.message.trim()),
    onSuccess: () => {
      toast('Permintaan bantuan terkirim ke Manajer dan Founder.')
      setHelpOpen(false)
      setHelp({ category: 'MATERIAL', message: '' })
      refresh()
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const cancelHelp = useMutation({
    mutationFn: (helpId: string) => portalApi.cancelHelp(helpId),
    onSuccess: () => {
      toast('Permintaan bantuan dicabut.')
      refresh()
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const addComment = useMutation({
    mutationFn: () => taskApi.addComment(id, comment.trim()),
    onSuccess: () => {
      setComment('')
      qc.invalidateQueries({ queryKey: ['comments', id] })
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })

  if (isLoading) return <Page><LoadingState /></Page>
  if (isError || !task) return <Page><ErrorState message="Tugas tidak ditemukan atau bukan tugas Anda." onRetry={() => refetch()} /></Page>

  const openHelp = task.helpRequests.find((h) => h.status === 'OPEN')
  const readOnly = !!task.takenOverAt
  const revisions = task.submissions.flatMap((s) => s.revisions)
  const canUpload = !readOnly && (task.status === 'IN_PROGRESS' || task.status === 'REVISION')

  return (
    <Page>
      <PageHeader back={{ to: '/freelancer/tasks', label: 'Tugas Saya' }} title="Detail Tugas Produksi" subtitle={`${task.title} · ${task.project.branch?.name ?? task.project.name}`} />
      {readOnly && (
        <p className="flex items-center gap-2 rounded-2xl bg-[#F3EEFD] px-4 py-3 text-sm font-semibold text-[#6C2BD9]">
          <Lock size={16} /> Tugas ini diambil alih. Anda hanya dapat melihat detailnya.
        </p>
      )}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
        <Card className="p-6">
          <h2 className="text-lg font-bold text-[#1E293B]">{task.title}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <StatusChip status={task.status} />
            {openHelp && <Chip tone="warning" icon={<LifeBuoy size={13} />}>Butuh Bantuan</Chip>}
            {task.revisionCount > 0 && <Chip tone="warning">Revisi {task.revisionCount}x</Chip>}
          </div>
          <dl className="mt-5 grid grid-cols-1 gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
            {[
              ['Proyek Cabang', task.project.branch?.name ?? task.project.name],
              ['Jenis Konten', task.contentType ? CONTENT_LABEL[task.contentType] : '—'],
              ['Tenggat Produksi', fmtDate(task.deadline)],
              ['Jadwal Posting', fmtDate(task.scheduledPostAt)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-[#64748B]">{k}</dt>
                <dd className="mt-1 font-semibold text-[#1E293B]">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 border-b border-[#E5E7EB]">
            <Tabs<Tab> value={tab} onChange={setTab} items={[{ value: 'brief', label: 'Brief' }, { value: 'revisions', label: 'Catatan Revisi', count: revisions.length }, { value: 'comments', label: 'Komentar' }]} />
          </div>
          <div className="mt-5 text-sm">
            {tab === 'brief' && (
              <div className="flex flex-col gap-3">
                {task.brief && <p className="font-semibold text-[#1E293B]">{task.brief.title}</p>}
                <p className="whitespace-pre-wrap rounded-2xl bg-[#F8F9FA] p-4 text-[#475569]">{task.brief?.content ?? task.description ?? 'Belum ada brief.'}</p>
                {task.assets.length > 0 && (
                  <div>
                    <p className="font-semibold text-[#1E293B]">Aset tugas</p>
                    {task.assets.map((a) => {
                      const href = getSafeExternalUrl(a.fileUrl)
                      return href ? (
                        <a key={a.id} href={href} target="_blank" rel="noopener noreferrer" className="mt-1 flex items-center gap-2 text-[#6C2BD9]">
                          <ExternalLink size={14} /> {a.name}
                        </a>
                      ) : null
                    })}
                  </div>
                )}
              </div>
            )}
            {tab === 'revisions' && (
              <div className="flex flex-col gap-3">
                {revisions.length === 0 && <p className="text-[#64748B]">Belum ada catatan revisi.</p>}
                {revisions.map((r) => (
                  <p key={r.id} className="rounded-2xl bg-[#FEF3C7] p-4 text-[#92400E]">
                    {r.notes}
                    <span className="block text-xs text-[#B45309]">— {r.reviewer.name}, {fmtDateTime(r.createdAt)}</span>
                  </p>
                ))}
              </div>
            )}
            {tab === 'comments' && (
              <div className="flex flex-col gap-3">
                {comments.data?.map((c) => (
                  <div key={c.id} className="flex gap-3">
                    <Avatar name={c.author.name} size={30} />
                    <p className="flex-1 rounded-2xl bg-[#F8F9FA] px-4 py-3">
                      <span className="block text-xs font-semibold">{c.author.name} · {fmtDateTime(c.createdAt)}</span>
                      {c.content}
                    </p>
                  </div>
                ))}
                {comments.data?.length === 0 && <p className="text-[#64748B]">Belum ada komentar.</p>}
                <textarea className={textareaClass} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Tulis komentar..." aria-label="Komentar" maxLength={2000} />
                <div className="flex justify-end">
                  <Button disabled={!comment.trim()} loading={addComment.isPending} onClick={() => addComment.mutate()}>Kirim</Button>
                </div>
              </div>
            )}
          </div>
        </Card>

        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-3 p-6">
            <h3 className="font-semibold text-[#1E293B]">Tindakan</h3>
            {task.status === 'TODO' && !readOnly && (
              <Button loading={setStatus.isPending} onClick={() => setStatus.mutate('IN_PROGRESS')}>
                <Play size={16} /> Mulai Kerjakan
              </Button>
            )}
            {(task.status === 'IN_PROGRESS' || task.status === 'REVISION') && !readOnly && (
              <Link to={`/freelancer/tasks/${task.id}/upload`}>
                <Button className="w-full"><Upload size={16} /> {task.status === 'REVISION' ? 'Kirim Revisi' : 'Upload Draft'}</Button>
              </Link>
            )}
            {task.status === 'IN_PROGRESS' && !readOnly && (
              <Button variant="ghost" loading={setStatus.isPending} onClick={() => setStatus.mutate('TODO')}>Kembalikan ke Belum Dikerjakan</Button>
            )}
            {task.status === 'REVIEW' && <p className="rounded-xl bg-[#EDE9FE] px-3 py-2 text-xs font-semibold text-[#6D28D9]">Draft sedang direview.</p>}
            {!readOnly && task.status !== 'COMPLETED' && !openHelp && (
              <Button variant="soft" onClick={() => setHelpOpen(true)}><LifeBuoy size={16} /> Butuh Bantuan</Button>
            )}
            {openHelp && (
              <div className="rounded-2xl bg-[#FEF3C7] p-4 text-xs text-[#92400E]">
                <p className="font-semibold">Butuh bantuan: {HELP_CATEGORY_LABEL[openHelp.category as keyof typeof HELP_CATEGORY_LABEL]}</p>
                <p className="mt-1">{openHelp.message}</p>
                <Button variant="outline" className="mt-3 h-9 w-full" loading={cancelHelp.isPending} onClick={() => cancelHelp.mutate(openHelp.id)}>Cabut permintaan</Button>
              </div>
            )}
            {!canUpload && task.status === 'TODO' && <p className="text-xs text-[#64748B]">Upload draft terbuka setelah tugas dimulai.</p>}
            {dueWithinDays(task.deadline, 3) && task.status !== 'COMPLETED' && (
              <p className="flex items-start gap-2 rounded-xl bg-[#FEF3C7] px-3 py-2 text-xs font-medium text-[#B45309]">
                <AlertTriangle size={16} className="shrink-0" /> Tenggat {fmtDate(task.deadline)}. Kirim draft sebelum tenggat.
              </p>
            )}
          </Card>
          <Card className="p-6">
            <h3 className="mb-3 font-semibold text-[#1E293B]">Riwayat Draft</h3>
            {task.submissions.length === 0 && <p className="text-sm text-[#64748B]">Belum ada draft.</p>}
            <ol className="flex flex-col gap-3 text-sm">
              {task.submissions.map((s, i) => (
                <li key={s.id}>
                  <p className="font-semibold text-[#1E293B]">Draft v{task.submissions.length - i}</p>
                  <p className="text-xs text-[#64748B]">{fmtDateTime(s.submittedAt)} · {s.status === 'PENDING' ? 'Menunggu review' : s.status === 'APPROVED' ? 'Disetujui' : s.status === 'REJECTED' ? 'Perlu revisi' : 'Digantikan'}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Butuh Bantuan"
        description="Manajer dan Founder akan diberi tahu. Tugas ditandai Butuh Bantuan."
        footer={
          <>
            <Button variant="outline" onClick={() => setHelpOpen(false)}>Batal</Button>
            <Button loading={sendHelp.isPending} disabled={!help.message.trim()} onClick={() => sendHelp.mutate()}>Kirim</Button>
          </>
        }
      >
        <Field label="Kategori">
          <select className={inputClass} value={help.category} onChange={(e) => setHelp({ ...help, category: e.target.value })}>
            {Object.entries(HELP_CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Keterangan (wajib)">
          <textarea className={textareaClass} value={help.message} onChange={(e) => setHelp({ ...help, message: e.target.value })} maxLength={1000} placeholder="Jelaskan kendala Anda..." />
        </Field>
      </Modal>
    </Page>
  )
}
