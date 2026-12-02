/**
 * Shared building blocks for the Hi-Fi v2 (Figma) screens.
 * Tokens follow the design: primary #6C2BD9, text #1E293B, muted #64748B,
 * surface white, bg #F8F9FA, radius 12/16/20/24, pill buttons.
 */
import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Bell, ChevronLeft, Inbox, Loader2, X } from 'lucide-react'
import { useAuth } from '@/contexts/useAuth'
import { notificationApi } from '@/services/workflow.service'
import { cx, initials } from '@/lib/cx'

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span
      title={name}
      style={{ width: size, height: size, fontSize: size * 0.35 }}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#BDA6F8] font-semibold text-[#4C1D95]"
    >
      {initials(name || '?')}
    </span>
  )
}

/** Bell with unread dot, linked to the role's notification page. */
export function NotificationBell() {
  const { user } = useAuth()
  const { data } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationApi.list('unread', 1),
    refetchInterval: 60_000,
  })
  const path = user?.role === 'FREELANCER' ? '/freelancer/notifications' : '/notifications'
  const unread = data?.unread ?? 0
  return (
    <Link
      to={path}
      aria-label={unread ? `Notifikasi, ${unread} belum dibaca` : 'Notifikasi'}
      className="relative flex h-11 w-11 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#64748B] hover:text-[#6C2BD9]"
    >
      <Bell size={20} strokeWidth={1.8} />
      {unread > 0 && <span className="absolute right-[10px] top-[9px] h-2 w-2 rounded-full bg-[#E11D48]" />}
    </Link>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
  back,
  titleAside,
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
  back?: { to: string; label: string }
  /** Shown next to the title (e.g. a step guide chip). */
  titleAside?: ReactNode
}) {
  const { user } = useAuth()
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0">
        {back && (
          <Link to={back.to} className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[#6C2BD9]">
            <ChevronLeft size={14} /> {back.label}
          </Link>
        )}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <h1 className="text-2xl font-bold leading-8 text-[#1E293B]">{title}</h1>
          {titleAside}
        </div>
        {subtitle && <p className="mt-1 text-xs font-medium leading-[18px] text-[#64748B]">{subtitle}</p>}
      </div>
      <div data-print-hide className="flex shrink-0 flex-wrap items-center gap-3">
        {actions}
        <NotificationBell />
        <Avatar name={user?.name ?? '?'} />
      </div>
    </header>
  )
}

export function Page({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-6 px-4 py-6 md:px-8 md:py-7">{children}</div>
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('rounded-[20px] bg-white p-5 shadow-[0_4px_16px_rgba(30,41,59,0.06),0_1px_2px_rgba(30,41,59,0.04)]', className)}>
      {children}
    </div>
  )
}

type ButtonVariant = 'primary' | 'outline' | 'soft' | 'ghost' | 'danger'

export function Button({
  variant = 'primary',
  className,
  loading,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; loading?: boolean }) {
  const styles: Record<ButtonVariant, string> = {
    primary: 'bg-[#6C2BD9] text-white shadow-[0_6px_8px_rgba(108,43,217,0.38)] hover:bg-[#5B21B6]',
    outline: 'border-2 border-[#6C2BD9] text-[#6C2BD9] bg-white hover:bg-[#F3EEFD]',
    soft: 'bg-[#F3EEFD] text-[#6C2BD9] hover:bg-[#EDE9FE]',
    ghost: 'text-[#64748B] hover:bg-[#F1F3F5]',
    danger: 'bg-[#E11D48] text-white hover:bg-[#BE123C]',
  }
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || loading}
      className={cx(
        'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        styles[variant],
        className,
      )}
    >
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  )
}

export type Tone = 'neutral' | 'primary' | 'info' | 'success' | 'warning' | 'urgent' | 'draft'

const TONES: Record<Tone, string> = {
  neutral: 'bg-[#E5E7EB] text-[#475569]',
  primary: 'bg-[#F3EEFD] text-[#6C2BD9]',
  info: 'bg-[#E0F2FE] text-[#0369A1]',
  success: 'bg-[#D1FAE5] text-[#047857]',
  warning: 'bg-[#FEF3C7] text-[#B45309]',
  urgent: 'bg-[#FFE4E6] text-[#BE123C]',
  draft: 'bg-[#EDE9FE] text-[#6D28D9]',
}

export function Chip({ tone = 'neutral', icon, children, className }: { tone?: Tone; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold', TONES[tone], className)}>
      {icon}
      {children}
    </span>
  )
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T
  onChange: (v: T) => void
  items: Array<{ value: T; label: string; count?: number }>
}) {
  return (
    <div role="tablist" className="flex flex-wrap gap-6 border-b border-transparent">
      {items.map((item) => (
        <button
          key={item.value}
          role="tab"
          type="button"
          aria-selected={value === item.value}
          onClick={() => onChange(item.value)}
          className={cx(
            'border-b-2 pb-2 text-sm transition-colors',
            value === item.value ? 'border-[#6C2BD9] font-semibold text-[#6C2BD9]' : 'border-transparent text-[#64748B] hover:text-[#1E293B]',
          )}
        >
          {item.label}
          {item.count !== undefined && <span className="ml-1 text-xs">({item.count})</span>}
        </button>
      ))}
    </div>
  )
}

export function Pills<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T
  onChange: (v: T) => void
  items: Array<{ value: T; label: string }>
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          aria-pressed={value === item.value}
          onClick={() => onChange(item.value)}
          className={cx(
            'h-9 rounded-full px-4 text-xs font-semibold transition-colors',
            value === item.value ? 'bg-[#6C2BD9] text-white' : 'border border-[#E5E7EB] bg-white text-[#475569] hover:border-[#6C2BD9]',
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  width = 560,
}: {
  open: boolean
  title: string
  description?: string
  onClose: () => void
  children?: ReactNode
  footer?: ReactNode
  width?: number
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E293B]/40 p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ maxWidth: width }}
        className="max-h-[90vh] w-full overflow-y-auto rounded-[24px] bg-white p-6 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#1E293B]">{title}</h2>
            {description && <p className="mt-1 text-sm text-[#64748B]">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-full p-1 text-[#64748B] hover:bg-[#F1F3F5]">
            <X size={18} />
          </button>
        </div>
        {children && <div className="mt-5 flex flex-col gap-4">{children}</div>}
        {footer && <div className="mt-6 flex flex-wrap justify-end gap-3">{footer}</div>}
      </div>
    </div>
  )
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold text-[#1E293B]">
      {label}
      {children}
      {hint && !error && <span className="text-xs font-medium text-[#64748B]">{hint}</span>}
      {error && <span className="text-xs font-medium text-[#BE123C]">{error}</span>}
    </label>
  )
}

export const inputClass =
  'h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-normal text-[#1E293B] outline-none focus:border-[#6C2BD9] focus:ring-2 focus:ring-[#6C2BD9]/15'
export const textareaClass =
  'min-h-24 w-full rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-sm font-normal text-[#1E293B] outline-none focus:border-[#6C2BD9] focus:ring-2 focus:ring-[#6C2BD9]/15'

export function LoadingState({ label = 'Memuat data...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-sm text-[#64748B]" aria-busy="true">
      <Loader2 size={20} className="animate-spin text-[#6C2BD9]" /> {label}
    </div>
  )
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F3EEFD] text-[#6C2BD9]">
        <Inbox size={24} />
      </span>
      <p className="text-sm font-semibold text-[#1E293B]">{title}</p>
      {description && <p className="max-w-sm text-xs text-[#64748B]">{description}</p>}
      {action}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-6 py-8 text-center">
      <AlertTriangle className="text-[#BE123C]" />
      <p className="text-sm font-medium text-[#B91C1C]">{message}</p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          Coba lagi
        </Button>
      )}
    </div>
  )
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-sm">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th
                key={h + i}
                className={cx(
                  'bg-[#F8F9FA] px-3 py-3 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]',
                  i === 0 && 'rounded-l-xl',
                  i === head.length - 1 && 'rounded-r-xl',
                )}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_td]:border-b [&_td]:border-[#E5E7EB] [&_td]:px-3 [&_td]:py-3">{children}</tbody>
      </table>
    </div>
  )
}
