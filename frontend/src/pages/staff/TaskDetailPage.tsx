import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, UserRound } from 'lucide-react'
import { useAuth } from '@/contexts/useAuth'
import { staffApi, taskApi } from '@/services/workflow.service'
import { Button, Card, Chip, ErrorState, Field, inputClass, LoadingState, Modal, Page, PageHeader, Tabs, textareaClass } from '@/components/ui/kit'
import { useToast } from '@/components/ui/toast-context'
import { ActivityTimeline, BriefPanel, CommentsPanel, DraftPanel, TakeoverLogPanel } from '@/components/workflow/TaskPanels'
import { DeadlineChip, FlagChips, StatusChip } from '@/components/workflow/TaskBits'
import { CONTENT_LABEL, errorMessage, fmtDate, HELP_CATEGORY_LABEL } from '@/lib/format'

type Tab = 'draft' | 'brief' | 'comments' | 'log'

/** FH-04 / MH-04 Detail Tugas with review (UC-14/15) and takeover (UC-12). */
export default function TaskDetailPage() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('draft')
  const [revisionOpen, setRevisionOpen] = useState(false)
  const [takeoverOpen, setTakeoverOpen] = useState(false)
  const [notes, setNotes] = useState('')
  const [reason, setReason] = useState('')
  const [newOwnerId, setNewOwnerId] = useState('')

  const { data: task, isLoading, isError, refetch } = useQuery({ queryKey: ['task', id], queryFn: () => taskApi.detail(id), enabled: !!id })
  const staff = useQuery({ queryKey: ['staff'], queryFn: staffApi.list, enabled: takeoverOpen })
  const pending = task?.submissions.find((s) => s.status === 'PENDING')

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['task', id] })
    qc.invalidateQueries({ queryKey: ['kanban'] })
    qc.invalidateQueries({ queryKey: ['dashboard-summary'] })
  }
  const approve = useMutation({
    mutationFn: () => taskApi.approve(pending!.id),
    onSuccess: () => {
      toast('Draft disetujui. Tugas selesai.')
      refresh()
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const revise = useMutation({
    mutationFn: () => taskApi.requestRevision(pending!.id, notes.trim()),
    onSuccess: () => {
      toast('Catatan revisi dikirim ke freelancer.')
      setRevisionOpen(false)
      setNotes('')
      refresh()
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const takeover = useMutation({
    mutationFn: () => taskApi.takeover(id, newOwnerId || user!.id, reason.trim()),
    onSuccess: () => {
      toast('Tugas berhasil diambil alih.')
      setTakeoverOpen(false)
      setReason('')
      refresh()
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const posted = useMutation({
    mutationFn: (value: boolean) => taskApi.markPosted(id, value),
    onSuccess: () => {
      toast('Status posting diperbarui.')
      refresh()
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })

  if (isLoading) return <Page><LoadingState /></Page>
  if (isError || !task) return <Page><ErrorState message="Tugas tidak ditemukan atau gagal dimuat." onRetry={() => refetch()} /></Page>

  const iAmOwner = task.activeAssignments.some((a) => a.user.id === user?.id)
  const inTrouble = task.flags.isAtRisk || task.flags.helpOpen || task.flags.noUpdate || task.flags.revisionExcess
  const openHelp = task.helpRequests.find((h) => h.status === 'OPEN')
  const troubleReason = openHelp
    ? `Butuh bantuan (${HELP_CATEGORY_LABEL[openHelp.category as keyof typeof HELP_CATEGORY_LABEL] ?? 'Lainnya'}): ${openHelp.message}`
    : task.flags.isAtRisk
      ? 'Berisiko telat: belum ada draft menjelang tenggat'
      : task.flags.noUpdate
        ? 'Tanpa pembaruan dari freelancer'
        : task.flags.revisionExcess
          ? `Revisi berlebih (${task.revisionCount} kali)`
          : '—'
  const done = task.status === 'COMPLETED'
  const warning =
    task.flags.isOverdue
      ? 'Tenggat produksi sudah lewat.'
      : task.flags.deadlineState === 'CRITICAL' || task.flags.deadlineState === 'NEAR'
        ? `Tenggat produksi tinggal ${task.flags.daysUntilDeadline} hari. Pantau terus.`
        : task.flags.postLate
          ? 'Jadwal posting sudah terlewat.'
          : null

  return (
    <Page>
      <PageHeader
        back={{ to: '/monitoring', label: 'Pemantauan' }}
        title="Detail Tugas"
        subtitle={`${task.title} · ${task.project.branch?.name ?? task.project.name}`}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
        <Card className="p-6">
          <h2 className="text-lg font-bold text-[#1E293B]">{task.title}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <StatusChip status={task.status} />
            {!done && <DeadlineChip days={task.flags.daysUntilDeadline} state={task.flags.deadlineState} />}
            <FlagChips flags={task.flags} />
            {task.revisionCount > 0 && <Chip tone="warning">Revisi {task.revisionCount}x</Chip>}
            {task.postedAt && <Chip tone="success">Sudah diposting</Chip>}
          </div>
          <dl className="mt-5 grid grid-cols-1 gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
            {[
              ['Proyek Cabang', task.project.branch?.name ?? task.project.name],
              ['Jenis Konten', task.contentType ? CONTENT_LABEL[task.contentType] : '—'],
              ['Penanggung jawab', task.activeAssignments.map((a) => a.user.name).join(', ') || '—'],
              ['Dibuat oleh', task.createdBy.name],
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
            <Tabs<Tab>
              value={tab}
              onChange={setTab}
              items={[
                { value: 'draft', label: 'Draft' },
                { value: 'brief', label: 'Brief' },
                { value: 'comments', label: 'Komentar', count: task.comments.length },
                { value: 'log', label: 'Log Pengalihan' },
              ]}
            />
          </div>
          <div className="mt-5">
            {tab === 'draft' && <DraftPanel task={task} />}
            {tab === 'brief' && <BriefPanel task={task} />}
            {tab === 'comments' && <CommentsPanel task={task} />}
            {tab === 'log' && <TakeoverLogPanel task={task} />}
          </div>
        </Card>

        <div className="flex flex-col gap-6">
          <Card className="p-6">
            <h3 className="font-semibold text-[#1E293B]">Tindakan Review</h3>
            <p className="mt-1 text-xs text-[#64748B]">
              {pending ? 'Draft menunggu keputusan Anda.' : done ? 'Tugas sudah selesai.' : 'Belum ada draft yang menunggu review.'}
            </p>
            {iAmOwner && task.takenOverAt && (
              <p className="mt-3 flex items-center gap-2 rounded-xl bg-[#F3EEFD] px-3 py-2 text-xs font-semibold text-[#6C2BD9]">
                <UserRound size={14} /> Anda penanggung jawab tugas ini
              </p>
            )}
            <div className="mt-4 flex flex-col gap-3">
              <Button disabled={!pending} loading={approve.isPending} onClick={() => approve.mutate()}>
                Setujui Draft
              </Button>
              <Button variant="outline" disabled={!pending} onClick={() => setRevisionOpen(true)}>
                Minta Revisi
              </Button>
              {!done && (
                <Button
                  variant="soft"
                  disabled={!inTrouble}
                  title={inTrouble ? undefined : 'Takeover hanya untuk tugas berisiko telat atau butuh bantuan (UC-12)'}
                  onClick={() => setTakeoverOpen(true)}
                >
                  Takeover Tugas
                </Button>
              )}
              {!done && !inTrouble && (
                <p className="text-[11px] text-[#64748B]">Takeover tersedia saat tugas berisiko telat, tanpa pembaruan, revisi berlebih, atau butuh bantuan.</p>
              )}
              {done && (
                <Button variant="soft" loading={posted.isPending} onClick={() => posted.mutate(!task.postedAt)}>
                  {task.postedAt ? 'Batalkan tanda posting' : 'Tandai sudah diposting'}
                </Button>
              )}
            </div>
            {warning && (
              <p className="mt-4 flex items-start gap-2 rounded-xl bg-[#FEF3C7] px-3 py-2 text-xs font-medium text-[#B45309]">
                <AlertTriangle size={16} className="shrink-0" /> {warning}
              </p>
            )}
          </Card>
          <Card className="p-6">
            <h3 className="mb-4 font-semibold text-[#1E293B]">Riwayat Aktivitas</h3>
            <ActivityTimeline task={task} />
          </Card>
        </div>
      </div>

      <Modal
        open={revisionOpen}
        onClose={() => setRevisionOpen(false)}
        title="Minta Revisi"
        description={`Revisi ke-${task.revisionCount + 1}. Catatan wajib diisi dan dikirim ke freelancer.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setRevisionOpen(false)}>Batal</Button>
            <Button loading={revise.isPending} disabled={!notes.trim()} onClick={() => revise.mutate()}>Kirim Revisi</Button>
          </>
        }
      >
        {task.revisionCount >= 4 && (
          <p className="rounded-xl bg-[#FFE4E6] px-3 py-2 text-xs font-semibold text-[#BE123C]">
            Revisi ini melebihi batas 4 kali. Kartu akan ditandai dan Founder diberi tahu.
          </p>
        )}
        <Field label="Catatan revisi">
          <textarea className={textareaClass} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="Jelaskan bagian yang perlu diperbaiki..." />
        </Field>
      </Modal>

      <Modal
        open={takeoverOpen}
        onClose={() => setTakeoverOpen(false)}
        title="Takeover Tugas"
        description="Tugas dialihkan dari freelancer ke penanggung jawab baru. Freelancer lama diberi tahu dan pengalihan dicatat."
        footer={
          <>
            <Button variant="outline" onClick={() => setTakeoverOpen(false)}>Batal</Button>
            <Button loading={takeover.isPending} disabled={!reason.trim()} onClick={() => takeover.mutate()}>Konfirmasi Takeover</Button>
          </>
        }
      >
        <dl className="grid grid-cols-1 gap-3 rounded-2xl bg-[#F8F9FA] p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-[#64748B]">Penanggung jawab saat ini</dt>
            <dd className="font-semibold text-[#1E293B]">{task.activeAssignments.map((a) => a.user.name).join(', ') || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#64748B]">Tenggat</dt>
            <dd className="font-semibold text-[#1E293B]">{fmtDate(task.deadline)}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-[#64748B]">Alasan kendala</dt>
            <dd className="font-semibold text-[#1E293B]">{troubleReason}</dd>
          </div>
        </dl>
        <Field label="Penanggung jawab baru">
          <select className={inputClass} value={newOwnerId} onChange={(e) => setNewOwnerId(e.target.value)}>
            <option value="">Saya sendiri ({user?.name})</option>
            {staff.data
              ?.filter((s) => s.id !== user?.id)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.role === 'FOUNDER' ? 'Founder' : 'Manajer'})
                </option>
              ))}
          </select>
        </Field>
        <Field label="Alasan pengalihan">
          <textarea className={textareaClass} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Contoh: freelancer sakit, tenggat besok" />
        </Field>
      </Modal>
    </Page>
  )
}
