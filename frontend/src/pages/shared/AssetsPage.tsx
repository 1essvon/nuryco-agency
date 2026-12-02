import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Folder, Link2, Plus, Search, Trash2 } from 'lucide-react'
import { useAuth } from '@/contexts/useAuth'
import { assetApi, type Asset, type AssetCategory } from '@/services/workflow.service'
import { getProjects } from '@/services/project.service'
import { freelancerPortalService } from '@/services/freelancer-portal.service'
import { Button, Card, Chip, EmptyState, ErrorState, Field, inputClass, LoadingState, Modal, Page, PageHeader, Tabs } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { useToast } from '@/components/ui/toast-context'
import { errorCode, errorMessage } from '@/lib/format'

const CATEGORY_LABEL: Record<AssetCategory, string> = { BRAND: 'Brand', REFERENCE: 'Referensi', TEMPLATE: 'Template', PHOTO: 'Foto', FOOTAGE: 'Footage' }
const ICON: Record<AssetCategory, React.ReactNode> = {
  BRAND: <Folder size={22} />,
  REFERENCE: <Link2 size={22} />,
  TEMPLATE: <FileText size={22} />,
  PHOTO: <Folder size={22} />,
  FOOTAGE: <Folder size={22} />,
}
type TabValue = 'ALL' | AssetCategory

/** FH-14 / MH-15 / FR-12 Aset (UC-16/17). */
export default function AssetsPage() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const [tab, setTab] = useState<TabValue>('ALL')
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ name: '', fileUrl: '', category: 'BRAND' as AssetCategory, projectId: '' })
  const [duplicate, setDuplicate] = useState(false)
  const [deleting, setDeleting] = useState<Asset | null>(null)
  const isFreelancer = user?.role === 'FREELANCER'

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['assets', tab, search],
    queryFn: () => assetApi.list({ category: tab === 'ALL' ? undefined : tab, search: search.trim() || undefined }),
  })
  const projects = useQuery({
    queryKey: ['asset-projects', user?.role],
    enabled: adding,
    queryFn: async () => {
      if (isFreelancer) {
        const tasks = await freelancerPortalService.getTasks()
        const map = new Map<string, string>(tasks.map((t) => [t.project.id, t.project.name]))
        return [...map].map(([id, name]) => ({ id, name }))
      }
      const res = await getProjects({ limit: 100 })
      return res.data.map((p) => ({ id: p.id, name: p.name }))
    },
  })

  const create = useMutation({
    mutationFn: (confirmDuplicate: boolean) =>
      assetApi.create({ ...form, projectId: form.projectId || null, confirmDuplicate }),
    onSuccess: () => {
      toast('Aset ditambahkan.')
      setAdding(false)
      setDuplicate(false)
      setForm({ name: '', fileUrl: '', category: 'BRAND', projectId: '' })
      qc.invalidateQueries({ queryKey: ['assets'] })
    },
    onError: (e) => {
      if (errorCode(e) === 'DUPLICATE_ASSET') setDuplicate(true)
      else toast(errorMessage(e), 'error')
    },
  })
  const remove = useMutation({
    mutationFn: (id: string) => assetApi.remove(id),
    onSuccess: () => {
      toast('Aset dihapus.')
      setDeleting(null)
      qc.invalidateQueries({ queryKey: ['assets'] })
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const open = async (asset: Asset) => {
    try {
      const { url } = await assetApi.download(asset.id) // UC-17: logged on the server
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }

  return (
    <Page>
      <PageHeader
        title="Aset"
        subtitle="Tautan brand, referensi, dan template"
        actions={<Button onClick={() => setAdding(true)}><Plus size={16} /> Tambah Aset</Button>}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs<TabValue>
          value={tab}
          onChange={setTab}
          items={[
            { value: 'ALL', label: 'Semua' },
            { value: 'BRAND', label: 'Brand' },
            { value: 'REFERENCE', label: 'Referensi' },
            { value: 'TEMPLATE', label: 'Template' },
            { value: 'PHOTO', label: 'Foto' },
            { value: 'FOOTAGE', label: 'Footage' },
          ]}
        />
        <label className="relative">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#64748B]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari aset" aria-label="Cari aset" className={cx(inputClass, 'w-64 rounded-full pl-10')} />
        </label>
      </div>
      {isLoading && <LoadingState />}
      {isError && <ErrorState message="Gagal memuat aset." onRetry={() => refetch()} />}
      {data?.length === 0 && <Card><EmptyState title={search ? 'Aset tidak ditemukan' : 'Belum ada aset'} /></Card>}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {data?.map((a) => (
          <Card key={a.id} className="flex flex-col gap-4">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F3EEFD] text-[#6C2BD9]">{ICON[a.category]}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[#1E293B]">{a.name}</p>
                <p className="truncate text-xs text-[#64748B]">{a.fileUrl.replace(/^https:\/\/(www\.)?/, '')}</p>
                {a.project && <p className="text-xs text-[#94A3B8]">{a.project.name}</p>}
              </div>
              {(!isFreelancer || a.uploadedBy.id === user?.id) && (
                <button type="button" aria-label={`Hapus ${a.name}`} onClick={() => setDeleting(a)} className="rounded-full p-2 text-[#94A3B8] hover:bg-[#FFE4E6] hover:text-[#BE123C]">
                  <Trash2 size={16} />
                </button>
              )}
            </div>
            <div className="flex items-center justify-between">
              <Chip tone="primary">{CATEGORY_LABEL[a.category]}</Chip>
              <Button variant="soft" onClick={() => open(a)}>Buka</Button>
            </div>
          </Card>
        ))}
        <button type="button" onClick={() => setAdding(true)} className="flex min-h-36 items-center gap-4 rounded-[20px] border-2 border-dashed border-[#6C2BD9] bg-[#F5F1FE] p-5 text-left">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#6C2BD9] text-white"><Plus /></span>
          <span>
            <span className="block font-semibold text-[#6C2BD9]">Tambah aset baru</span>
            <span className="text-xs text-[#64748B]">Tautan brand, referensi, atau template</span>
          </span>
        </button>
      </div>

      <Modal
        open={adding}
        onClose={() => { setAdding(false); setDuplicate(false) }}
        title="Tambah Aset"
        footer={
          <>
            <Button variant="outline" onClick={() => setAdding(false)}>Batal</Button>
            <Button loading={create.isPending} disabled={!form.name.trim() || !form.fileUrl.trim() || (isFreelancer && !form.projectId)} onClick={() => create.mutate(duplicate)}>
              {duplicate ? 'Tetap Simpan' : 'Simpan'}
            </Button>
          </>
        }
      >
        {duplicate && <p className="rounded-xl bg-[#FEF3C7] px-3 py-2 text-xs font-semibold text-[#B45309]">Aset serupa sudah ada. Simpan lagi untuk tetap menambahkannya.</p>}
        <Field label="Nama aset">
          <input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={200} />
        </Field>
        <Field label="Tautan" hint="Gunakan tautan HTTPS (Google Drive, Docs, dsb.)">
          <input className={inputClass} type="url" value={form.fileUrl} onChange={(e) => setForm({ ...form, fileUrl: e.target.value })} placeholder="https://drive.google.com/..." />
        </Field>
        <div>
          <p className="mb-2 text-sm font-semibold text-[#1E293B]">Kategori</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(CATEGORY_LABEL) as AssetCategory[]).map((c) => (
              <button key={c} type="button" aria-pressed={form.category === c} onClick={() => setForm({ ...form, category: c })} className={cx('h-9 rounded-full px-4 text-xs font-semibold', form.category === c ? 'bg-[#6C2BD9] text-white' : 'bg-[#F3EEFD] text-[#6C2BD9]')}>
                {CATEGORY_LABEL[c]}
              </button>
            ))}
          </div>
        </div>
        <Field label={isFreelancer ? 'Proyek' : 'Proyek (opsional, kosong = aset umum)'}>
          <select className={inputClass} value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
            <option value="">{isFreelancer ? 'Pilih proyek' : 'Aset umum'}</option>
            {projects.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Hapus aset?"
        description={deleting ? `"${deleting.name}" akan dihapus permanen.` : undefined}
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
