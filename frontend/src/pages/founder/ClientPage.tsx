import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, MapPin, Plus, Search } from 'lucide-react'
import { createBranch, createClient, getClients, type Client } from '@/services/client.service'
import { Button, Card, Chip, EmptyState, ErrorState, Field, inputClass, LoadingState, Modal, Page, PageHeader, textareaClass } from '@/components/ui/kit'
import { useToast } from '@/components/ui/toast-context'
import { cx } from '@/lib/cx'
import { errorMessage } from '@/lib/format'

/**
 * Klien & cabang (data master for UC-03; no dedicated Figma screen, styled
 * with the Hi-Fi v2 kit). Projects are created per client and branch.
 */
export default function ClientPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [clientForm, setClientForm] = useState<{ name: string; description: string } | null>(null)
  const [branchFor, setBranchFor] = useState<Client | null>(null)
  const [branch, setBranch] = useState({ name: '', address: '' })
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['clients', search], queryFn: () => getClients({ limit: 100, search: search.trim() || undefined }) })
  const invalidate = () => qc.invalidateQueries({ queryKey: ['clients'] })

  const addClient = useMutation({
    mutationFn: () => createClient({ name: clientForm!.name.trim(), description: clientForm!.description.trim() || undefined }),
    onSuccess: () => { toast('Klien ditambahkan.'); setClientForm(null); invalidate() },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const addBranch = useMutation({
    mutationFn: () => createBranch(branchFor!.id, { name: branch.name.trim(), address: branch.address.trim() || undefined }),
    onSuccess: () => { toast('Cabang ditambahkan.'); setBranchFor(null); setBranch({ name: '', address: '' }); invalidate() },
    onError: (e) => toast(errorMessage(e), 'error'),
  })

  return (
    <Page>
      <PageHeader
        title="Klien"
        subtitle="Klien dan cabang yang dipakai untuk proyek cabang"
        actions={
          <>
            <label className="relative">
              <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari klien" aria-label="Cari klien" className={cx(inputClass, 'w-56 rounded-full pl-10')} />
            </label>
            <Button onClick={() => setClientForm({ name: '', description: '' })}><Plus size={16} /> Tambah Klien</Button>
          </>
        }
      />
      {isLoading && <LoadingState />}
      {isError && <ErrorState message="Gagal memuat klien." onRetry={() => refetch()} />}
      {data?.data.length === 0 && <Card><EmptyState title="Belum ada klien" /></Card>}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {data?.data.map((c) => (
          <Card key={c.id} className="flex flex-col gap-3">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F3EEFD] text-[#6C2BD9]"><Building2 size={22} /></span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[#1E293B]">{c.name}</p>
                <p className="text-xs text-[#64748B]">{c.description || 'Tanpa deskripsi'}</p>
              </div>
              {!c.isActive && <Chip tone="neutral">Nonaktif</Chip>}
            </div>
            <div className="flex flex-wrap gap-2">
              {c.branches.map((b) => (
                <Chip key={b.id} tone="primary" icon={<MapPin size={12} />}>{b.name}</Chip>
              ))}
              {c.branches.length === 0 && <span className="text-xs text-[#94A3B8]">Belum ada cabang</span>}
            </div>
            <div className="flex justify-end">
              <Button variant="soft" onClick={() => setBranchFor(c)}><Plus size={14} /> Tambah Cabang</Button>
            </div>
          </Card>
        ))}
      </div>
      <Modal
        open={!!clientForm}
        onClose={() => setClientForm(null)}
        title="Tambah klien"
        footer={<><Button variant="outline" onClick={() => setClientForm(null)}>Batal</Button><Button loading={addClient.isPending} disabled={!clientForm?.name.trim()} onClick={() => addClient.mutate()}>Simpan</Button></>}
      >
        {clientForm && (
          <>
            <Field label="Nama klien"><input className={inputClass} maxLength={200} value={clientForm.name} onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })} /></Field>
            <Field label="Deskripsi"><textarea className={textareaClass} maxLength={2000} value={clientForm.description} onChange={(e) => setClientForm({ ...clientForm, description: e.target.value })} /></Field>
          </>
        )}
      </Modal>
      <Modal
        open={!!branchFor}
        onClose={() => setBranchFor(null)}
        title="Tambah cabang"
        description={branchFor ? `Cabang baru untuk ${branchFor.name}.` : undefined}
        footer={<><Button variant="outline" onClick={() => setBranchFor(null)}>Batal</Button><Button loading={addBranch.isPending} disabled={!branch.name.trim()} onClick={() => addBranch.mutate()}>Simpan</Button></>}
      >
        <Field label="Nama cabang"><input className={inputClass} maxLength={200} value={branch.name} onChange={(e) => setBranch({ ...branch, name: e.target.value })} placeholder="Contoh: Cabang D" /></Field>
        <Field label="Alamat"><input className={inputClass} maxLength={500} value={branch.address} onChange={(e) => setBranch({ ...branch, address: e.target.value })} /></Field>
      </Modal>
    </Page>
  )
}
