import axios from 'axios'
import type { Tone } from '@/components/ui/kit'

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'REVISION' | 'COMPLETED'
export type ContentType = 'SCRIPT' | 'DESIGN' | 'VIDEO' | 'PHOTO'
export type DeadlineState = 'SAFE' | 'NEAR' | 'CRITICAL' | 'OVERDUE' | 'NONE'

export const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: 'Belum Dikerjakan',
  IN_PROGRESS: 'Sedang Dikerjakan',
  REVIEW: 'Menunggu Review',
  REVISION: 'Perlu Revisi',
  COMPLETED: 'Selesai',
}

export const STATUS_TONE: Record<TaskStatus, Tone> = {
  TODO: 'neutral',
  IN_PROGRESS: 'info',
  REVIEW: 'draft',
  REVISION: 'warning',
  COMPLETED: 'success',
}

export const CONTENT_LABEL: Record<ContentType, string> = {
  SCRIPT: 'Script',
  DESIGN: 'Desain',
  VIDEO: 'Video',
  PHOTO: 'Foto',
}

export const DEADLINE_TONE: Record<DeadlineState, Tone> = {
  SAFE: 'success',
  NEAR: 'warning',
  CRITICAL: 'urgent',
  OVERDUE: 'urgent',
  NONE: 'neutral',
}

// Labels as used in the Rekap Gaji design (MH-16).
export const SPECIALIZATION_LABEL = { WRITER: 'Scriptwriter', DESIGNER: 'Desainer Grafis', EDITOR: 'Video Editor' } as const
export const ROLE_LABEL = { FOUNDER: 'Founder', MANAGEMENT: 'Manajer', FREELANCER: 'Freelancer' } as const

export const HELP_CATEGORY_LABEL = {
  TIME: 'Waktu',
  MATERIAL: 'Bahan / footage',
  BRIEF_UNCLEAR: 'Brief kurang jelas',
  OTHER: 'Lainnya',
} as const

/** "H-3", "H-0", "Lewat 2 hari" */
export function hLabel(days: number | null | undefined): string | null {
  if (days === null || days === undefined) return null
  if (days < 0) return `Lewat ${Math.abs(days)} hari`
  return `H-${days}`
}

const dateFmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function fmtDate(v: string | Date | null | undefined) {
  return v ? dateFmt.format(new Date(v)) : '—'
}
export function fmtDateTime(v: string | Date | null | undefined) {
  return v ? dateTimeFmt.format(new Date(v)) : '—'
}

export function timeAgo(v: string | Date) {
  const diff = Date.now() - new Date(v).getTime()
  const m = Math.round(diff / 60000)
  if (m < 1) return 'baru saja'
  if (m < 60) return `${m} menit lalu`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} jam lalu`
  const d = Math.round(h / 24)
  if (d === 1) return 'Kemarin'
  return `${d} hari lalu`
}

export const rupiah = (n: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n).replace(/\s/g, '')

/** Extracts the backend's Indonesian error message. */
export function errorMessage(err: unknown, fallback = 'Terjadi kesalahan. Coba lagi.'): string {
  if (axios.isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message
    if (msg) return msg
    if (!err.response) return 'Tidak dapat terhubung ke server.'
  }
  return fallback
}

export function errorCode(err: unknown): string | undefined {
  if (axios.isAxiosError(err)) return (err.response?.data as { code?: string } | undefined)?.code
  return undefined
}

export function toDateInput(d: Date) {
  return d.toISOString().slice(0, 10)
}

export function dueWithinDays(deadline: string | null, days: number) {
  return !!deadline && new Date(deadline).getTime() - Date.now() < days * 86400000
}

/** "+Rp100.000" / "−Rp50.000" / "—" */
export function signedRupiah(n: number) {
  if (!n) return '—'
  return `${n > 0 ? '+' : '−'}${rupiah(Math.abs(n))}`
}

export function monthLabel(period: string) {
  const [y, m] = period.split('-').map(Number)
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1))
}

export function currentPeriod(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

/** The current month and the 11 before it, newest first. */
export function recentPeriods(now = new Date()) {
  return Array.from({ length: 12 }, (_, i) => currentPeriod(new Date(now.getFullYear(), now.getMonth() - i, 1)))
}

/** Whole days until a deadline, rounded up (H-x). */
export function daysUntil(deadline: string) {
  return Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000)
}
