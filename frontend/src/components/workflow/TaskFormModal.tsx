import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getProjects } from '@/services/project.service'
import { getBriefs } from '@/services/brief.service'
import { getFreelancers } from '@/services/freelancer.service'
import type { Task, TaskPriority } from '@/services/task.service'
import type { TaskFormValue } from '@/lib/task-form'
import { Button, Field, inputClass, Modal, textareaClass } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { CONTENT_LABEL, STATUS_LABEL, toDateInput, type ContentType, type TaskStatus } from '@/lib/format'
import { manualStatusOptions } from '@/lib/task-status'

/** UC-05 Assign Task form (create / edit). */
export default function TaskFormModal({
  task,
  initial,
  saving,
  error,
  onClose,
  onSubmit,
}: {
  task: Task | null
  initial: TaskFormValue
  saving: boolean
  error: string
  onClose: () => void
  onSubmit: (value: TaskFormValue) => void
}) {
  const [form, setForm] = useState(initial)
  const [today] = useState(() => toDateInput(new Date()))
  const projects = useQuery({ queryKey: ['task-form', 'projects'], queryFn: () => getProjects({ limit: 100, status: 'ACTIVE' }) })
  const briefs = useQuery({ queryKey: ['task-form', 'briefs'], queryFn: () => getBriefs({ limit: 100 }) })
  const freelancers = useQuery({ queryKey: ['task-form', 'freelancers'], queryFn: () => getFreelancers({ limit: 100 }) })
  const set = <K extends keyof TaskFormValue>(key: K, value: TaskFormValue[K]) => setForm((f) => ({ ...f, [key]: value }))
  const deadlineChanged = !task || initial.deadline !== form.deadline
  const projectBriefs = (briefs.data?.data ?? []).filter((b) => b.projectId === form.projectId)
  const activeFreelancers = (freelancers.data?.data ?? []).filter((f) => f.isActive)
  const missing = !form.title.trim() || !form.projectId

  return (
    <Modal
      open
      onClose={onClose}
      width={680}
      title={task ? 'Ubah Tugas' : 'Tambah Tugas'}
      description="Freelancer nonaktif tidak ditampilkan. Pengingat H-7, H-3, H-1 dijadwalkan otomatis."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button loading={saving} disabled={missing} onClick={() => onSubmit(form)}>Simpan</Button>
        </>
      }
    >
      {error && <p role="alert" className="rounded-xl bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#B91C1C]">{error}</p>}
      <Field label="Judul / Tema">
        <input className={inputClass} value={form.title} maxLength={200} onChange={(e) => set('title', e.target.value)} />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Proyek Cabang">
          <select className={inputClass} value={form.projectId} onChange={(e) => setForm((f) => ({ ...f, projectId: e.target.value, briefId: '' }))}>
            <option value="">Pilih proyek</option>
            {projects.data?.data.map((p) => <option key={p.id} value={p.id}>{p.name}{p.branch ? ` · ${p.branch.name}` : ''}</option>)}
          </select>
        </Field>
        <Field label="Brief (opsional)">
          <select className={inputClass} value={form.briefId} disabled={!form.projectId} onChange={(e) => set('briefId', e.target.value)}>
            <option value="">Tanpa brief</option>
            {projectBriefs.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
          </select>
        </Field>
        <Field label="Jenis konten">
          <select className={inputClass} value={form.contentType} onChange={(e) => set('contentType', e.target.value as TaskFormValue['contentType'])}>
            <option value="">Pilih jenis</option>
            {(Object.keys(CONTENT_LABEL) as ContentType[]).map((t) => <option key={t} value={t}>{CONTENT_LABEL[t]}</option>)}
          </select>
        </Field>
        <Field label="Prioritas">
          <select className={inputClass} value={form.priority} onChange={(e) => set('priority', e.target.value as TaskPriority)}>
            <option value="LOW">Rendah</option>
            <option value="MEDIUM">Sedang</option>
            <option value="HIGH">Tinggi</option>
            <option value="URGENT">Mendesak</option>
          </select>
        </Field>
        <Field label="Platform">
          <input className={inputClass} value={form.platform} maxLength={60} placeholder="Instagram, TikTok…" onChange={(e) => set('platform', e.target.value)} />
        </Field>
        <Field label="Format">
          <input className={inputClass} value={form.format} maxLength={60} placeholder="Reels, Carousel, Story…" onChange={(e) => set('format', e.target.value)} />
        </Field>
        <Field label="Tenggat produksi" hint={deadlineChanged ? 'Tidak boleh sebelum hari ini.' : undefined}>
          <input type="date" className={inputClass} value={form.deadline} min={deadlineChanged ? today : undefined} onChange={(e) => set('deadline', e.target.value)} />
        </Field>
        <Field label="Jadwal posting">
          <input type="date" className={inputClass} value={form.scheduledPostAt} onChange={(e) => set('scheduledPostAt', e.target.value)} />
        </Field>
        {task && (
          <Field label="Status" hint="Selesai hanya lewat persetujuan review; Menunggu Review hanya lewat unggah draf.">
            <select className={inputClass} value={form.status} onChange={(e) => set('status', e.target.value as TaskStatus)}>
              {manualStatusOptions(task.status).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </Field>
        )}
      </div>
      <Field label="Arahan konten">
        <textarea className={textareaClass} value={form.description} maxLength={5000} onChange={(e) => set('description', e.target.value)} />
      </Field>
      <div>
        <p className="mb-2 text-sm font-semibold text-[#1E293B]">Freelancer penanggung jawab</p>
        <div className="flex flex-wrap gap-2">
          {activeFreelancers.map((f) => {
            const on = form.freelancerIds.includes(f.id)
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => set('freelancerIds', on ? form.freelancerIds.filter((x) => x !== f.id) : [...form.freelancerIds, f.id])}
                className={cx('h-9 rounded-full px-4 text-xs font-semibold', on ? 'bg-[#6C2BD9] text-white' : 'border border-[#E5E7EB] bg-white text-[#475569]')}
              >
                {f.name}
              </button>
            )
          })}
          {freelancers.data && activeFreelancers.length === 0 && <p className="text-xs text-[#64748B]">Belum ada freelancer aktif.</p>}
        </div>
      </div>
    </Modal>
  )
}

