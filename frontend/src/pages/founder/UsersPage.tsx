import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, FileX2, Lock, MoreHorizontal, Search } from 'lucide-react'
import { staffApi, userApi, type ManagedUser } from '@/services/workflow.service'
import { Avatar, Button, Card, Chip, EmptyState, ErrorState, Field, inputClass, LoadingState, Modal, Page, PageHeader, Table } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { useToast } from '@/components/ui/toast-context'
import { errorCode, errorMessage, fmtDate, ROLE_LABEL, rupiah, SPECIALIZATION_LABEL } from '@/lib/format'

type FormState = { id?: string; name: string; email: string; phone: string; role: 'MANAGEMENT' | 'FREELANCER'; specialization: '' | 'WRITER' | 'DESIGNER' | 'EDITOR'; ratePerWork: string; password: string }
const EMPTY: FormState = { name: '', email: '', phone: '', role: 'FREELANCER', specialization: 'WRITER', ratePerWork: '', password: '' }

interface ActiveTask { id: string; title: string; deadline: string | null }

/** FH-15 Pengguna (UC-02, Founder only). */
export default function UsersPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<FormState | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  const [deactivate, setDeactivate] = useState<{ user: ManagedUser; tasks: ActiveTask[] } | null>(null)
  const [takeoverTo, setTakeoverTo] = useState('')
  const [resetting, setResetting] = useState<ManagedUser | null>(null)
  const [tempPassword, setTempPassword] = useState('')
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['users', search], queryFn: () => userApi.list(search.trim() || undefined) })
  const staff = useQuery({ queryKey: ['staff'], queryFn: staffApi.list, enabled: !!deactivate })
  const invalidate = () => qc.invalidateQueries({ queryKey: ['users'] })

  const save = useMutation({
    mutationFn: (f: FormState) => {
      const body = {
        name: f.name,
        email: f.email,
        phone: f.phone || null,
        role: f.role,
        specialization: f.role === 'FREELANCER' ? f.specialization || null : null,
        ratePerWork: f.role === 'FREELANCER' && f.ratePerWork !== '' ? Number(f.ratePerWork) : null,
      }
      return f.id ? userApi.update(f.id, body) : userApi.create({ ...body, password: f.password })
    },
    onSuccess: (_d, f) => {
      toast(f.id ? 'Pengguna diperbarui.' : 'Pengguna ditambahkan.')
      setForm(null)
      invalidate()
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const setStatus = useMutation({
    mutationFn: (v: { user: ManagedUser; isActive: boolean; confirm?: boolean; takeoverToUserId?: string }) =>
      userApi.setStatus(v.user.id, { isActive: v.isActive, confirm: v.confirm, takeoverToUserId: v.takeoverToUserId }),
    onSuccess: (_d, v) => {
      toast(v.isActive ? 'Akun diaktifkan.' : 'Akun dinonaktifkan.')
      setDeactivate(null)
      setTakeoverTo('')
      invalidate()
    },
    onError: (e, v) => {
      // UC-02: account still holds active tasks -> warn and offer takeover first.
      if (errorCode(e) === 'HAS_ACTIVE_TASKS') {
        const body = (e as { response?: { data?: { activeTasks?: ActiveTask[] } } }).response?.data
        setDeactivate({ user: v.user, tasks: body?.activeTasks ?? [] })
      } else toast(errorMessage(e), 'error')
    },
  })
  const reset = useMutation({
    mutationFn: () => userApi.resetPassword(resetting!.id, tempPassword),
    onSuccess: () => {
      toast('Kata sandi sementara disimpan. Sampaikan ke pengguna secara pribadi.')
      setResetting(null)
      setTempPassword('')
      invalidate()
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const unlock = useMutation({
    mutationFn: (id: string) => userApi.unlock(id),
    onSuccess: () => {
      toast('Kunci akun dibuka.')
      invalidate()
    },
  })

  return (
    <Page>
      <PageHeader
        title="Pengguna"
        subtitle="Kelola akun Manajer dan Freelancer"
        actions={
          <>
            <Button onClick={() => setForm({ ...EMPTY })}>Tambah Pengguna</Button>
            <label className="relative">
              <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari pengguna" aria-label="Cari pengguna" className={cx(inputClass, 'w-56 rounded-full pl-10')} />
            </label>
          </>
        }
      />
      <Card className="p-6">
        {isLoading && <LoadingState />}
        {isError && <ErrorState message="Gagal memuat pengguna." onRetry={() => refetch()} />}
        {data?.length === 0 && <EmptyState title="Tidak ada pengguna" />}
        {!!data?.length && (
          <Table head={['Nama', 'Peran', 'Cabang', 'Status', 'Email', '']}>
            {data.map((u) => (
              <tr key={u.id}>
                <td>
                  <span className="flex items-center gap-3 font-medium">
                    <Avatar name={u.name} size={28} /> {u.name}
                  </span>
                </td>
                <td>
                  {ROLE_LABEL[u.role]}
                  {u.specialization && <span className="block text-xs text-[#64748B]">{SPECIALIZATION_LABEL[u.specialization]}</span>}
                  {u.role === 'FREELANCER' && (
                    <span className={`block text-xs ${u.ratePerWork === null ? 'font-semibold text-[#E11D48]' : 'text-[#64748B]'}`}>
                      {u.ratePerWork === null ? 'Tarif belum diatur' : `${rupiah(Number(u.ratePerWork))}/karya`}
                    </span>
                  )}
                </td>
                <td>{u.role === 'FREELANCER' ? u.branches.join(', ') || '—' : 'Semua cabang'}</td>
                <td>
                  {u.isActive ? <Chip tone="success" icon={<CheckCircle2 size={13} />}>Aktif</Chip> : <Chip tone="neutral" icon={<FileX2 size={13} />}>Nonaktif</Chip>}
                  {u.lockedUntil && new Date(u.lockedUntil) > new Date() && (
                    <Chip tone="urgent" className="ml-1" icon={<Lock size={13} />}>Terkunci s/d {fmtDate(u.lockedUntil)}</Chip>
                  )}
                </td>
                <td>{u.email}</td>
                <td className="relative text-right">
                  {u.role !== 'FOUNDER' && (
                    <button type="button" aria-label={`Aksi untuk ${u.name}`} onClick={() => setMenu(menu === u.id ? null : u.id)} className="rounded-full p-2 hover:bg-[#F1F3F5]">
                      <MoreHorizontal size={18} />
                    </button>
                  )}
                  {menu === u.id && (
                    <div className="absolute right-3 z-10 mt-1 flex w-48 flex-col rounded-2xl bg-white p-2 text-left shadow-xl" onMouseLeave={() => setMenu(null)}>
                      <button type="button" className="rounded-lg px-3 py-2 text-sm hover:bg-[#F3EEFD]" onClick={() => { setMenu(null); setForm({ id: u.id, name: u.name, email: u.email, phone: u.phone ?? '', role: u.role === 'MANAGEMENT' ? 'MANAGEMENT' : 'FREELANCER', specialization: u.specialization ?? '', ratePerWork: u.ratePerWork === null ? '' : String(Number(u.ratePerWork)), password: '' }) }}>
                        Ubah data
                      </button>
                      <button type="button" className="rounded-lg px-3 py-2 text-sm hover:bg-[#F3EEFD]" onClick={() => { setMenu(null); setStatus.mutate({ user: u, isActive: !u.isActive }) }}>
                        {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button type="button" className="rounded-lg px-3 py-2 text-sm hover:bg-[#F3EEFD]" onClick={() => { setMenu(null); setResetting(u) }}>
                        Reset kata sandi
                      </button>
                      {u.lockedUntil && (
                        <button type="button" className="rounded-lg px-3 py-2 text-sm hover:bg-[#F3EEFD]" onClick={() => { setMenu(null); unlock.mutate(u.id) }}>
                          Buka kunci login
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? 'Ubah Pengguna' : 'Tambah Pengguna'}
        width={600}
        footer={
          <>
            <Button variant="outline" onClick={() => setForm(null)}>Batal</Button>
            <Button loading={save.isPending} onClick={() => form && save.mutate(form)}>Simpan</Button>
          </>
        }
      >
        {form && (
          <>
            <Field label="Nama"><input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Email (untuk login)"><input type="email" className={inputClass} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="No. WhatsApp"><input className={inputClass} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+62..." /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Peran">
                <select className={inputClass} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as FormState['role'] })}>
                  <option value="FREELANCER">Freelancer</option>
                  <option value="MANAGEMENT">Manajer</option>
                </select>
              </Field>
              {form.role === 'FREELANCER' && (
                <Field label="Spesialisasi">
                  <select className={inputClass} value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value as FormState['specialization'] })}>
                    <option value="WRITER">Writer</option>
                    <option value="DESIGNER">Designer</option>
                    <option value="EDITOR">Editor</option>
                  </select>
                </Field>
              )}
            </div>
            {form.role === 'FREELANCER' && (
              <Field label="Tarif per karya (Rp)" hint="Dipakai untuk Rekap Gaji: honor dasar = karya selesai × tarif.">
                <input type="number" min={0} step={1000} className={inputClass} value={form.ratePerWork} onChange={(e) => setForm({ ...form, ratePerWork: e.target.value })} placeholder="Belum diatur" />
              </Field>
            )}
            {!form.id && (
              <Field label="Password awal" hint="Minimal 8 karakter. Minta pengguna menggantinya di Profil.">
                <input type="password" className={inputClass} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
              </Field>
            )}
          </>
        )}
      </Modal>

      <Modal
        open={!!resetting}
        onClose={() => setResetting(null)}
        title="Reset kata sandi"
        description={resetting ? `Buat kata sandi sementara untuk ${resetting.name}. Semua sesi ${resetting.name} akan keluar dan kunci login dibuka.` : undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setResetting(null)}>Batal</Button>
            <Button loading={reset.isPending} disabled={tempPassword.length < 8} onClick={() => reset.mutate()}>Simpan</Button>
          </>
        }
      >
        <Field label="Kata sandi sementara" hint="Minimal 8 karakter. Minta pengguna menggantinya di Profil.">
          <input type="text" autoComplete="off" className={inputClass} value={tempPassword} onChange={(e) => setTempPassword(e.target.value)} />
        </Field>
      </Modal>

      <Modal
        open={!!deactivate}
        onClose={() => setDeactivate(null)}
        title="Akun masih memegang tugas aktif"
        description={deactivate ? `${deactivate.user.name} masih memegang ${deactivate.tasks.length} tugas. Alihkan tugas sebelum menonaktifkan akun.` : undefined}
        footer={
          deactivate && (
            <>
              <Button variant="outline" onClick={() => setStatus.mutate({ user: deactivate.user, isActive: false, confirm: true })}>
                Nonaktifkan tanpa alih
              </Button>
              <Button loading={setStatus.isPending} disabled={!takeoverTo} onClick={() => setStatus.mutate({ user: deactivate.user, isActive: false, confirm: true, takeoverToUserId: takeoverTo })}>
                Alihkan lalu Nonaktifkan
              </Button>
            </>
          )
        }
      >
        <ul className="list-disc pl-5 text-sm text-[#475569]">
          {deactivate?.tasks.map((t) => <li key={t.id}>{t.title} {t.deadline && `· tenggat ${fmtDate(t.deadline)}`}</li>)}
        </ul>
        <Field label="Alihkan tugas ke">
          <select className={inputClass} value={takeoverTo} onChange={(e) => setTakeoverTo(e.target.value)}>
            <option value="">Pilih Founder / Manajer</option>
            {staff.data?.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.role === 'FOUNDER' ? 'Founder' : 'Manajer'})</option>)}
          </select>
        </Field>
      </Modal>
    </Page>
  )
}
