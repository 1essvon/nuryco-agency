import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { createTask, deleteTask, getTasks, updateTask, type Task } from '@/services/task.service'
import { getProjects } from '@/services/project.service'
import { Button, Card, EmptyState, ErrorState, inputClass, LoadingState, Modal, Page, PageHeader, Pills, Table } from '@/components/ui/kit'
import { useToast } from '@/components/ui/toast-context'
import TaskFormModal from '@/components/workflow/TaskFormModal'
import { toFormValue, toTaskPayload, type TaskFormValue } from '@/lib/task-form'
import { StatusChip } from '@/components/workflow/TaskBits'
import { cx } from '@/lib/cx'
import { CONTENT_LABEL, errorMessage, fmtDate, type TaskStatus } from '@/lib/format'

type Filter = '' | TaskStatus

/** Daftar Tugas — UC-05 Assign Task (create/edit/delete) for Founder & Manager. */
export default function TaskPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<Filter>('')
  const [projectId, setProjectId] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<{ task: Task | null; initial: TaskFormValue } | null>(null)
  const [formError, setFormError] = useState('')
  const [deleting, setDeleting] = useState<Task | null>(null)

  const params = { page, limit: 10, search: search.trim() || undefined, status, projectId: projectId || undefined }
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['tasks', params], queryFn: () => getTasks(params) })
  const projects = useQuery({ queryKey: ['tasks', 'projects'], queryFn: () => getProjects({ limit: 100 }) })
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['tasks'] })
    qc.invalidateQueries({ queryKey: ['kanban'] })
  }

  const save = useMutation({
    mutationFn: async (f: TaskFormValue) => {
      const payload = toTaskPayload(f, editing?.task ?? null, editing?.initial)
      return editing?.task ? updateTask(editing.task.id, payload) : createTask({ ...payload, description: payload.description ?? undefined })
    },
    onSuccess: () => {
      toast(editing?.task ? 'Tugas diperbarui.' : 'Tugas ditambahkan dan freelancer diberi tahu.')
      setEditing(null)
      invalidate()
    },
    onError: (e) => setFormError(errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: (id: string) => deleteTask(id),
    onSuccess: () => {
      toast('Tugas dihapus.')
      setDeleting(null)
      invalidate()
    },
    onError: (e) => {
      setDeleting(null)
      toast(errorMessage(e), 'error')
    },
  })

  const open = (task: Task | null) => {
    setFormError('')
    const initial = toFormValue(task, { projectId })
    setEditing({ task, initial })
  }

  return (
    <Page>
      <PageHeader
        title="Daftar Tugas"
        subtitle="Buat dan tugaskan konten ke freelancer (UC-05)"
        actions={<Button onClick={() => open(null)}><Plus size={16} /> Tambah Tugas</Button>}
      />
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#64748B]" />
          <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} placeholder="Cari tugas, proyek, freelancer" aria-label="Cari tugas" className={cx(inputClass, 'w-72 rounded-full pl-10')} />
        </label>
        <select aria-label="Filter proyek" className="h-10 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm" value={projectId} onChange={(e) => { setProjectId(e.target.value); setPage(1) }}>
          <option value="">Semua Proyek</option>
          {projects.data?.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <Pills<Filter>
        value={status}
        onChange={(v) => { setStatus(v); setPage(1) }}
        items={[
          { value: '', label: `Semua (${data?.stats.total ?? 0})` },
          { value: 'TODO', label: `Belum Dikerjakan (${data?.stats.todo ?? 0})` },
          { value: 'IN_PROGRESS', label: `Sedang Dikerjakan (${data?.stats.inProgress ?? 0})` },
          { value: 'REVIEW', label: `Menunggu Review (${data?.stats.review ?? 0})` },
          { value: 'REVISION', label: `Perlu Revisi (${data?.stats.revision ?? 0})` },
          { value: 'COMPLETED', label: `Selesai (${data?.stats.completed ?? 0})` },
        ]}
      />
      <Card className="p-6">
        {isLoading && <LoadingState />}
        {isError && <ErrorState message="Gagal memuat tugas." onRetry={() => refetch()} />}
        {data && data.data.length === 0 && <EmptyState title="Belum ada tugas" description="Tambahkan tugas atau isi Content Planner pada brief." />}
        {data && data.data.length > 0 && (
          <Table head={['Judul', 'Cabang', 'Jenis', 'Freelancer', 'Status', 'Tenggat', 'Posting', '']}>
            {data.data.map((t) => (
              <tr key={t.id}>
                <td>
                  <Link to={`/tasks/${t.id}`} className="font-semibold text-[#1E293B] hover:text-[#6C2BD9]">{t.title}</Link>
                  {t.brief && <span className="block text-xs text-[#64748B]">{t.brief.title}</span>}
                </td>
                <td>{t.project.branch?.name ?? t.project.name}</td>
                <td>{t.contentType ? CONTENT_LABEL[t.contentType] : '—'}{t.format && <span className="block text-xs text-[#64748B]">{t.format}</span>}</td>
                <td>{t.assignments.map((a) => a.user.name).join(', ') || '—'}</td>
                <td><StatusChip status={t.status} /></td>
                <td>{fmtDate(t.deadline)}</td>
                <td>{fmtDate(t.scheduledPostAt)}</td>
                <td className="whitespace-nowrap text-right">
                  <button type="button" aria-label={`Ubah ${t.title}`} onClick={() => open(t)} className="rounded-full p-2 text-[#64748B] hover:bg-[#F3EEFD] hover:text-[#6C2BD9]"><Pencil size={16} /></button>
                  <button type="button" aria-label={`Hapus ${t.title}`} onClick={() => setDeleting(t)} className="rounded-full p-2 text-[#64748B] hover:bg-[#FFE4E6] hover:text-[#BE123C]"><Trash2 size={16} /></button>
                </td>
              </tr>
            ))}
          </Table>
        )}
        {data && data.pagination.totalPages > 1 && (
          <div className="mt-4 flex items-center justify-end gap-3 text-sm">
            <Button variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</Button>
            <span className="text-[#64748B]">Halaman {page} dari {data.pagination.totalPages}</span>
            <Button variant="ghost" disabled={page >= data.pagination.totalPages} onClick={() => setPage(page + 1)}>Berikutnya</Button>
          </div>
        )}
      </Card>

      {editing && (
        <TaskFormModal
          task={editing.task}
          initial={editing.initial}
          saving={save.isPending}
          error={formError}
          onClose={() => setEditing(null)}
          onSubmit={(v) => save.mutate(v)}
        />
      )}
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Hapus tugas?"
        description={deleting ? `"${deleting.title}" hanya bisa dihapus bila belum punya riwayat penugasan, draf, bantuan, atau takeover.` : undefined}
        width={480}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)}>Batal</Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>Hapus</Button>
          </>
        }
      />
    </Page>
  )
}
