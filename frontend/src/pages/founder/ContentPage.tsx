import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Paperclip, Plus, X } from 'lucide-react'
import { useAuth } from '@/contexts/useAuth'
import { briefApi, type BriefCard } from '@/services/workflow.service'
import { getProjects } from '@/services/project.service'
import { Avatar, Button, Card, EmptyState, ErrorState, Field, inputClass, LoadingState, Modal, Page, PageHeader, Tabs } from '@/components/ui/kit'
import { useToast } from '@/components/ui/toast-context'
import StepChip from '@/components/workflow/StepChip'
import { errorMessage } from '@/lib/format'

type Scope = 'all' | 'active' | 'archived'

/** FH-10 Brief Konten / MH-10 Brief dan Template: a brief holds a content planner and its tasks. */
export default function ContentPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const [scope, setScope] = useState<Scope>('all')
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ title: '', projectId: '' })
  const [deleting, setDeleting] = useState<BriefCard | null>(null)
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['briefs', scope], queryFn: () => briefApi.list(scope) })
  const projects = useQuery({ queryKey: ['briefs', 'projects'], queryFn: () => getProjects({ limit: 100, status: 'ACTIVE' }), enabled: adding })

  const create = useMutation({
    mutationFn: () => briefApi.create({ title: form.title.trim(), projectId: form.projectId }),
    onSuccess: (brief) => {
      toast('Brief ditambahkan. Isi content planner-nya.')
      setAdding(false)
      setForm({ title: '', projectId: '' })
      qc.invalidateQueries({ queryKey: ['briefs'] })
      navigate(`/content/${brief.id}`)
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const remove = useMutation({
    mutationFn: (id: string) => briefApi.remove(id),
    onSuccess: () => {
      toast('Brief dihapus.')
      setDeleting(null)
      qc.invalidateQueries({ queryKey: ['briefs'] })
    },
    onError: (e) => {
      setDeleting(null)
      toast(errorMessage(e), 'error')
    },
  })

  return (
    <Page>
      <PageHeader
        title={user?.role === 'MANAGEMENT' ? 'Brief dan Template' : 'Brief Konten'}
        subtitle="Satu brief berisi content planner dan tugas produksinya"
        titleAside={<StepChip steps={['Buka brief', 'Isi Content Planner', 'Freelancer mengerjakan tugas']} />}
        actions={<Button onClick={() => setAdding(true)}><Plus size={16} /> Tambah Brief</Button>}
      />
      <Tabs<Scope> value={scope} onChange={setScope} items={[{ value: 'all', label: 'Semua' }, { value: 'active', label: 'Aktif' }, { value: 'archived', label: 'Arsip' }]} />
      {isLoading && <LoadingState />}
      {isError && <ErrorState message="Gagal memuat brief." onRetry={() => refetch()} />}
      {data?.length === 0 && <Card><EmptyState title="Belum ada brief" description="Tambahkan brief, lalu isi content planner untuk membuat tugas." /></Card>}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {data?.map((b) => (
          <Card key={b.id} className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-semibold text-[#1E293B]">{b.title}</h2>
              <button type="button" aria-label={`Hapus ${b.title}`} onClick={() => setDeleting(b)} className="rounded-full p-1 text-[#64748B] hover:bg-[#FFE4E6] hover:text-[#BE123C]">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-[#64748B]">{b.project.branch?.name ?? b.project.name}{b.project.status === 'ARCHIVED' && ' · diarsipkan'}</p>
            <p className="line-clamp-2 text-sm text-[#475569]">{b.content || `${b.taskCount} konten di content planner · ${b.completedCount} selesai`}</p>
            <div className="mt-auto flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-xs text-[#64748B]"><Paperclip size={14} /> {b.linkCount} tautan referensi</span>
              <span className="flex items-center gap-3">
                <span className="flex -space-x-2">
                  {b.freelancers.slice(0, 3).map((f) => <Avatar key={f.id} name={f.name} size={28} />)}
                </span>
                <Link to={`/content/${b.id}`}><Button variant="soft">Buka Brief</Button></Link>
              </span>
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="Tambah brief"
        description="Beri nama brief. Content planner dibuat kosong dan bisa diisi setelahnya."
        footer={
          <div className="grid w-full grid-cols-2 gap-3">
            <Button variant="outline" onClick={() => setAdding(false)}>Batal</Button>
            <Button loading={create.isPending} disabled={!form.title.trim() || !form.projectId} onClick={() => create.mutate()}>Tambah Brief</Button>
          </div>
        }
      >
        <Field label="Nama brief">
          <input className={inputClass} value={form.title} maxLength={200} placeholder="Contoh: Brief Promo Ramadan" onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </Field>
        <Field label="Proyek cabang">
          <select className={inputClass} value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
            <option value="">Pilih proyek</option>
            {projects.data?.data.map((p) => <option key={p.id} value={p.id}>{p.name}{p.branch ? ` · ${p.branch.name}` : ''}</option>)}
          </select>
        </Field>
      </Modal>
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Hapus brief?"
        description={deleting ? `"${deleting.title}" akan dihapus. Tugas di dalamnya tetap ada, tetapi tidak lagi terhubung ke brief.` : undefined}
        width={520}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)}>Batal</Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>Hapus Brief</Button>
          </>
        }
      />
    </Page>
  )
}
