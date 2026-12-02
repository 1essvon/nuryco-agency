import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/useAuth'
import { Button } from '@/components/ui/kit'

const STEPS = {
  FOUNDER: {
    intro: 'Pantau seluruh proyek agency dari satu tempat.',
    start: '/dashboard',
    steps: [
      ['Dasbor', 'Lihat status proyek, tugas berisiko, dan tenggat minggu ini.'],
      ['Pemantauan', 'Buka Kanban untuk memantau tugas dan melakukan takeover.'],
      ['Laporan Progres dan Aset', 'Cek kinerja tim dan simpan tautan brand di satu tempat.'],
    ],
  },
  MANAGEMENT: {
    intro: 'Kelola proyek cabang dan pastikan konten terkirim tepat waktu.',
    start: '/dashboard',
    steps: [
      ['Dasbor Status Proyek', 'Lihat jumlah tugas per status dan yang berisiko telat.'],
      ['Brief dan Template', 'Buat brief, lalu tugaskan konten ke freelancer.'],
      ['Review dan Revisi', 'Setujui draft atau kirim catatan revisi.'],
    ],
  },
  FREELANCER: {
    intro: 'Semua tugas produksi Anda ada di sini.',
    start: '/freelancer/tasks',
    steps: [
      ['Tugas Saya', 'Lihat tugas, tenggat, dan status pengerjaan.'],
      ['Detail Tugas', 'Baca brief, mulai kerjakan, atau minta bantuan.'],
      ['Upload Draft', 'Kirim tautan Canva, CapCut, atau Drive untuk direview.'],
    ],
  },
} as const

const storageKey = (userId: string) => `nuryco:onboarded:${userId}`

function hasSeen(userId: string) {
  try {
    return window.localStorage.getItem(storageKey(userId)) === '1'
  } catch {
    return true
  }
}

/** FH-02a / MH-02a / FR-02a "Panduan pertama kali" (dismissal remembered per browser). */
export default function OnboardingGuide() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(() => (user ? !hasSeen(user.id) : false))
  if (!user || !open) return null
  const content = STEPS[user.role]

  const close = () => {
    try {
      window.localStorage.setItem(storageKey(user.id), '1')
    } catch {
      /* storage unavailable: guide simply shows again next time */
    }
    setOpen(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E293B]/30 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="onboarding-title" className="w-full max-w-[560px] rounded-[28px] bg-white p-7 shadow-2xl">
        <p className="text-xs font-bold uppercase tracking-wide text-[#6C2BD9]">Pertama kali masuk</p>
        <h2 id="onboarding-title" className="mt-2 text-2xl font-bold text-[#1E293B]">
          Selamat datang di Nuryco, {user.role === 'FREELANCER' ? user.name.split(' ')[0] : user.role === 'FOUNDER' ? 'Founder' : 'Manajer'}
        </h2>
        <p className="mt-2 text-sm text-[#64748B]">{content.intro}</p>
        <ol className="mt-5 flex flex-col gap-3">
          {content.steps.map(([title, text], i) => (
            <li key={title} className="flex items-center gap-4 rounded-2xl bg-[#F5F1FE] px-4 py-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#6C2BD9] text-sm font-bold text-white">{i + 1}</span>
              <span>
                <span className="block text-sm font-semibold text-[#1E293B]">{title}</span>
                <span className="block text-xs text-[#64748B]">{text}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={close}>
            Lewati
          </Button>
          <Button
            onClick={() => {
              close()
              navigate(content.start)
            }}
          >
            Mulai Jelajahi
          </Button>
        </div>
      </div>
    </div>
  )
}
