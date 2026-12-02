import { useState, type FormEvent } from 'react'
import { useAuth } from '@/contexts/useAuth'
import { Button, Card, Field, inputClass, Page, PageHeader } from '@/components/ui/kit'
import { useToast } from '@/components/ui/toast-context'
import { errorMessage, ROLE_LABEL, SPECIALIZATION_LABEL } from '@/lib/format'

/** FH-17 / MH-16 / FR-11 Profil: name, phone (UML noWA), password. */
export default function SettingsPage() {
  const { user, updateProfile, changePassword } = useAuth()
  const toast = useToast()
  const [name, setName] = useState(user?.name ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [saving, setSaving] = useState(false)
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [pwSaving, setPwSaving] = useState(false)
  const [pwError, setPwError] = useState('')
  if (!user) return null
  const dirty = name.trim() !== user.name || (phone || '') !== (user.phone || '')
  const roleLine =
    user.role === 'FREELANCER'
      ? `${user.specialization ? SPECIALIZATION_LABEL[user.specialization] : 'Freelancer'} · Nuryco Agency`
      : `${ROLE_LABEL[user.role]} · Nuryco Agency`

  const saveProfile = async () => {
    setSaving(true)
    try {
      await updateProfile(name.trim(), phone.trim() || null)
      toast('Profil disimpan.')
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setSaving(false)
    }
  }
  const savePassword = async (e: FormEvent) => {
    e.preventDefault()
    setPwError('')
    if (pw.next.length < 8) return setPwError('Kata sandi baru minimal 8 karakter.')
    if (pw.next !== pw.confirm) return setPwError('Ulangi kata sandi baru tidak cocok.')
    setPwSaving(true)
    try {
      await changePassword(pw.current, pw.next, pw.confirm)
      setPw({ current: '', next: '', confirm: '' })
      toast('Kata sandi diubah. Sesi lain telah keluar.')
    } catch (err) {
      setPwError(errorMessage(err))
    } finally {
      setPwSaving(false)
    }
  }

  return (
    <Page>
      <PageHeader title="Profil" subtitle="Kelola data akun Anda" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_360px]">
        <Card className="flex flex-col gap-5 p-6">
          <div className="flex items-center gap-5">
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#BDA6F8] text-2xl font-bold text-[#4C1D95]">
              {user.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
            </span>
            <div>
              <p className="text-lg font-semibold text-[#1E293B]">{user.name}</p>
              <p className="text-xs text-[#64748B]">{roleLine}</p>
            </div>
          </div>
          <Field label="Nama lengkap">
            <input className={inputClass} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Email" hint="Email dipakai untuk masuk dan hanya dapat diubah Founder.">
              <input className={inputClass} value={user.email} disabled />
            </Field>
            <Field label="Nomor telepon">
              <input className={inputClass} value={phone} placeholder="0812 0000 0000" onChange={(e) => setPhone(e.target.value)} />
            </Field>
          </div>
          <Field label="Peran">
            <input className={inputClass} value={ROLE_LABEL[user.role]} disabled />
          </Field>
          <div className="mt-auto flex justify-between gap-3 pt-6">
            <Button variant="outline" disabled={!dirty} onClick={() => { setName(user.name); setPhone(user.phone ?? '') }}>Batal</Button>
            <Button loading={saving} disabled={!dirty || name.trim().length < 2} onClick={saveProfile}>Simpan</Button>
          </div>
        </Card>
        <Card className="h-fit p-6">
          <form className="flex flex-col gap-4" onSubmit={savePassword}>
            <h2 className="font-semibold text-[#1E293B]">Keamanan</h2>
            <Field label="Kata sandi lama"><input type="password" autoComplete="current-password" className={inputClass} value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
            <Field label="Kata sandi baru"><input type="password" autoComplete="new-password" placeholder="Minimal 8 karakter" className={inputClass} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
            <Field label="Ulangi kata sandi baru" error={pwError || undefined}><input type="password" autoComplete="new-password" placeholder="Ulangi kata sandi" className={inputClass} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Field>
            <Button type="submit" loading={pwSaving} disabled={!pw.current || !pw.next}>Ubah Kata Sandi</Button>
          </form>
        </Card>
      </div>
    </Page>
  )
}
