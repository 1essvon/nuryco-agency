import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, MoreHorizontal, Pencil, Search, UserRound } from 'lucide-react'
import { getDashboardSummary, type DashboardProject } from '@/services/dashboard.service'
import { getClients } from '@/services/client.service'
import { getProjects } from '@/services/project.service'
import { kanbanApi, projectApi } from '@/services/workflow.service'
import { Avatar, Button, Card, EmptyState, ErrorState, Field, inputClass, LoadingState, Modal, Page, PageHeader, Table, textareaClass } from '@/components/ui/kit'
import { useToast } from '@/components/ui/toast-context'
import AvatarStack from '@/components/workflow/AvatarStack'
import { StatusChip } from '@/components/workflow/TaskBits'
import { cx } from '@/lib/cx'
import { CONTENT_LABEL, errorMessage, fmtDate, toDateInput } from '@/lib/format'

const TINTS = ['#C4B5FD', '#9AD0F2', '#F9A8D4', '#86E3CF']

interface FormState {
  id?: string
  name: string
  description: string
  clientId: string
  branchId: string
  startDate: string
  endDate: string
  status: 'ACTIVE' | 'COMPLETED'
}
const EMPTY: FormState = { name: '', description: '', clientId: '', branchId: '', startDate: '', endDate: '', status: 'ACTIVE' }

/** FH-07 / MH-07 Proyek Cabang (UC-03): cards per project + all content of the projects. */
export default function ProjectPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [branchId, setBranchId] = useState('')
  const [takenOver, setTakenOver] = useState(false)
  const [form, setForm] = useState<FormState | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  const [archiving, setArchiving] = useState<DashboardProject | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  const summary = useQuery({ queryKey: ['dashboard-summary'], queryFn: getDashboardSummary })
  const query = { branchId: branchId || undefined, flag: takenOver ? 'takenOver' : undefined, search: search.trim() || undefined }
  const tasks = useQuery({ queryKey: ['kanban', 'projects', query], queryFn: () => kanbanApi.list(query) })
  const clients = useQuery({ queryKey: ['clients', 'all'], queryFn: () => getClients({ limit: 100 }), enabled: !!form })
  const archived = useQuery({ queryKey: ['projects', 'archived'], queryFn: () => getProjects({ limit: 100, status: 'ARCHIVED' }), enabled: showArchived })
  const projects = useQuery({ queryKey: ['projects', 'all-active'], queryFn: () => getProjects({ limit: 100 }), enabled: !!form?.id })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['dashboard-summary'] })
    qc.invalidateQueries({ queryKey: ['projects'] })
    qc.invalidateQueries({ queryKey: ['kanban'] })
  }
  const save = useMutation({
    mutationFn: (f: FormState) => {
      const body = {
        name: f.name.trim(),
        description: f.description.trim() || null,
        branchId: f.branchId || null,
        startDate: f.startDate || null,
        endDate: f.endDate || null,
      }
      return f.id ? projectApi.update(f.id, { ...body, status: f.status }) : projectApi.create({ ...body, clientId: f.clientId })
    },
    onSuccess: (_d, f) => {
      toast(f.id ? 'Proyek diperbarui.' : 'Proyek cabang ditambahkan.')
      setForm(null)
      invalidate()
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const archive = useMutation({
    mutationFn: (id: string) => projectApi.archive(id),
    onSuccess: () => {
      toast('Proyek diarsipkan.')
      setArchiving(null)
      invalidate()
    },
    onError: (e) => {
      setArchiving(null)
      toast(errorMessage(e), 'error')
    },
  })

  const edit = (p: DashboardProject) => {
    setMenu(null)
    const full = projects.data?.data.find((x) => x.id === p.id)
    setForm({
      id: p.id,
      name: p.name,
      description: full?.description ?? '',
      clientId: full?.clientId ?? '',
      branchId: full?.branchId ?? '',
      startDate: full?.startDate ? toDateInput(new Date(full.startDate)) : '',
      endDate: full?.endDate ? toDateInput(new Date(full.endDate)) : '',
      status: p.status === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE',
    })
  }
  const selectedClient = clients.data?.data.find((c) => c.id === form?.clientId)

  return (
    <Page>
      <PageHeader
        title="Proyek Cabang"
        subtitle="Proyek cabang beserta seluruh konten dan tugas produksi"
        actions={
          <>
            <label className="relative">
              <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari konten" aria-label="Cari konten" className={cx(inputClass, 'w-56 rounded-full pl-10')} />
            </label>
            <Button onClick={() => setForm({ ...EMPTY })}>Tambah Cabang</Button>
          </>
        }
      />

      {summary.isLoading && <LoadingState />}
      {summary.isError && <ErrorState message="Gagal memuat proyek." onRetry={() => summary.refetch()} />}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {summary.data?.projects.map((p, i) => (
          <div key={p.id} className="relative rounded-[20px] p-4" style={{ background: TINTS[i % 4] }}>
            <div className="flex items-start justify-between gap-2">
              <Link to={`/monitoring?projectId=${p.id}`} className="font-semibold text-[#1E293B] hover:underline">{p.name}</Link>
              <button type="button" aria-label={`Aksi ${p.name}`} onClick={() => { setMenu(menu === p.id ? null : p.id); qc.prefetchQuery({ queryKey: ['projects', 'all-active'], queryFn: () => getProjects({ limit: 100 }) }) }} className="rounded-full p-1 text-[#1E293B]/70 hover:bg-white/40">
                <MoreHorizontal size={18} />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#1E293B]/80">{p.totalTasks} konten · {p.freelancers.length} freelancer{p.branch ? ` · ${p.branch}` : ''}</p>
            <div className="mt-2 min-h-7"><AvatarStack people={p.freelancers} ring={TINTS[i % 4]} /></div>
            <div className="mt-3 h-2 rounded bg-white">
              <div className="h-2 rounded bg-[#4C1D95]" style={{ width: `${p.progress}%` }} />
            </div>
            {menu === p.id && (
              <div className="absolute right-3 top-10 z-10 flex w-44 flex-col rounded-2xl bg-white p-2 text-sm shadow-xl" onMouseLeave={() => setMenu(null)}>
                <button type="button" className="flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[#F3EEFD]" onClick={() => edit(p)}><Pencil size={14} /> Ubah proyek</button>
                <button type="button" className="flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[#F3EEFD]" onClick={() => { setMenu(null); setArchiving(p) }}><Archive size={14} /> Arsipkan</button>
              </div>
            )}
          </div>
        ))}
        {summary.data?.projects.length === 0 && <Card className="sm:col-span-2 xl:col-span-4"><EmptyState title="Belum ada proyek aktif" /></Card>}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Filter cabang" value={branchId} onChange={(e) => setBranchId(e.target.value)} className="h-10 rounded-xl border-[1.5px] border-[#6C2BD9] bg-white px-3 text-sm font-semibold">
          <option value="">Semua Cabang</option>
          {tasks.data?.filters.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <button type="button" aria-pressed={takenOver} onClick={() => setTakenOver(!takenOver)} className={cx('flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold', takenOver ? 'border-[#6C2BD9] bg-[#F3EEFD] text-[#6C2BD9]' : 'border-[#E5E7EB] bg-white text-[#475569]')}>
          <UserRound size={14} /> Diambil alih Founder
        </button>
        <button type="button" className="ml-auto text-xs font-semibold text-[#6C2BD9]" onClick={() => setShowArchived(!showArchived)}>
          {showArchived ? 'Sembunyikan arsip' : 'Lihat proyek diarsipkan'}
        </button>
      </div>

      {showArchived && (
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-[#1E293B]">Proyek diarsipkan</h2>
          {archived.data?.data.length === 0 && <p className="text-sm text-[#64748B]">Tidak ada proyek diarsipkan.</p>}
          <ul className="flex flex-wrap gap-2">
            {archived.data?.data.map((p) => <li key={p.id} className="rounded-full bg-[#F1F5F9] px-3 py-1 text-xs text-[#475569]">{p.name}</li>)}
          </ul>
        </Card>
      )}

      <Card className="p-6">
        {tasks.isLoading && <LoadingState />}
        {tasks.data?.data.length === 0 && <EmptyState title="Tidak ada konten" description="Tambahkan konten lewat Content Planner pada brief." />}
        {!!tasks.data?.data.length && (
          <Table head={['Judul', 'Cabang', 'Jenis', 'Freelancer', 'Status', 'Tenggat']}>
            {tasks.data.data.map((t) => (
              <tr key={t.id} className="cursor-pointer hover:bg-[#F8F9FA]" onClick={() => navigate(`/tasks/${t.id}`)}>
                <td className="font-semibold text-[#1E293B]">{t.title}</td>
                <td>{t.project.branch?.name ?? t.project.name}</td>
                <td>{t.contentType ? CONTENT_LABEL[t.contentType] : '—'}</td>
                <td>{t.primaryAssignee ? <span className="flex items-center gap-2"><Avatar name={t.primaryAssignee.name} size={24} /> {t.primaryAssignee.name}</span> : '—'}</td>
                <td><StatusChip status={t.status} /></td>
                <td>{fmtDate(t.deadline)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? 'Ubah proyek cabang' : 'Tambah proyek cabang'}
        description="Nama proyek harus unik per klien."
        width={600}
        footer={
          <>
            <Button variant="outline" onClick={() => setForm(null)}>Batal</Button>
            <Button loading={save.isPending} disabled={!form?.name.trim() || (!form?.id && !form?.clientId)} onClick={() => form && save.mutate(form)}>Simpan</Button>
          </>
        }
      >
        {form && (
          <>
            <Field label="Nama proyek"><input className={inputClass} maxLength={200} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            {!form.id && (
              <Field label="Klien" hint="Klien dan cabang dikelola di menu Klien.">
                <select className={inputClass} value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value, branchId: '' })}>
                  <option value="">Pilih klien</option>
                  {clients.data?.data.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
            )}
            <Field label="Cabang">
              <select className={inputClass} value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} disabled={!form.id && !form.clientId}>
                <option value="">Tanpa cabang</option>
                {(selectedClient?.branches ?? clients.data?.data.find((c) => c.branches.some((b) => b.id === form.branchId))?.branches ?? []).map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Mulai"><input type="date" className={inputClass} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></Field>
              <Field label="Selesai"><input type="date" className={inputClass} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></Field>
            </div>
            {form.id && (
              <Field label="Status" hint="Selesai hanya bila semua tugas sudah Selesai. Untuk mengarsipkan, gunakan menu Arsipkan.">
                <select className={inputClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as FormState['status'] })}>
                  <option value="ACTIVE">Aktif</option>
                  <option value="COMPLETED">Selesai</option>
                </select>
              </Field>
            )}
            <Field label="Deskripsi"><textarea className={textareaClass} maxLength={5000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          </>
        )}
      </Modal>
      <Modal
        open={!!archiving}
        onClose={() => setArchiving(null)}
        title="Arsipkan proyek?"
        description={archiving ? `"${archiving.name}" hanya bisa diarsipkan bila semua tugasnya sudah Selesai.` : undefined}
        width={500}
        footer={
          <>
            <Button variant="outline" onClick={() => setArchiving(null)}>Batal</Button>
            <Button loading={archive.isPending} onClick={() => archiving && archive.mutate(archiving.id)}>Arsipkan</Button>
          </>
        }
      />
    </Page>
  )
}
