import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarX2, CheckCircle2, ClipboardCheck, Clock3, LifeBuoy, RotateCcw, Upload, UserRound } from 'lucide-react'
import { useAuth } from '@/contexts/useAuth'
import { notificationApi, type AppNotification, type NotificationTab } from '@/services/workflow.service'
import { Button, Card, EmptyState, ErrorState, LoadingState, Page, PageHeader, Tabs } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { timeAgo } from '@/lib/format'

function iconFor(type: string) {
  switch (type) {
    case 'DRAFT_SUBMITTED':
    case 'SUBMISSION_RECEIVED':
      return { icon: <Upload size={20} />, bg: 'bg-[#6C2BD9]' }
    case 'HELP_REQUEST':
      return { icon: <LifeBuoy size={20} />, bg: 'bg-[#F59E0B]' }
    case 'AT_RISK':
    case 'H_1':
    case 'REVISION_ESCALATION':
      return { icon: <AlertTriangle size={20} />, bg: 'bg-[#E11D48]' }
    case 'POST_LATE':
      return { icon: <CalendarX2 size={20} />, bg: 'bg-[#E11D48]' }
    case 'TASK_DONE':
    case 'SUBMISSION_APPROVED':
      return { icon: <CheckCircle2 size={20} />, bg: 'bg-[#10B981]' }
    case 'REVISION_REQUESTED':
      return { icon: <RotateCcw size={20} />, bg: 'bg-[#F59E0B]' }
    case 'TAKEOVER':
      return { icon: <UserRound size={20} />, bg: 'bg-[#6C2BD9]' }
    case 'NO_UPDATE':
    case 'H_3':
    case 'H_7':
      return { icon: <Clock3 size={20} />, bg: 'bg-[#8B5CF6]' }
    default:
      return { icon: <ClipboardCheck size={20} />, bg: 'bg-[#0284C7]' }
  }
}

/** FH-06 / MH-06 / FR-07 Notifikasi. */
export default function NotificationsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [tab, setTab] = useState<NotificationTab>('all')
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['notifications', tab], queryFn: () => notificationApi.list(tab) })
  const invalidate = () => qc.invalidateQueries({ queryKey: ['notifications'] })
  const readAll = useMutation({ mutationFn: notificationApi.readAll, onSuccess: invalidate })
  const readOne = useMutation({ mutationFn: notificationApi.read, onSuccess: invalidate })

  const open = (n: AppNotification) => {
    if (!n.isRead) readOne.mutate(n.id)
    if (n.task) navigate(user?.role === 'FREELANCER' ? `/freelancer/tasks/${n.task.id}` : `/tasks/${n.task.id}`)
  }

  return (
    <Page>
      <PageHeader title="Notifikasi" subtitle="Pembaruan terbaru dari tim produksi" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs<NotificationTab>
          value={tab}
          onChange={setTab}
          items={[
            { value: 'all', label: 'Semua' },
            { value: 'unread', label: 'Belum dibaca' },
            { value: 'review', label: 'Review' },
            { value: 'escalation', label: 'Eskalasi' },
          ]}
        />
        <Button variant="outline" loading={readAll.isPending} disabled={!data?.unread} onClick={() => readAll.mutate()}>
          Tandai semua dibaca
        </Button>
      </div>
      <Card className="p-2">
        {isLoading && <LoadingState />}
        {isError && <ErrorState message="Gagal memuat notifikasi." onRetry={() => refetch()} />}
        {data?.data.length === 0 && <EmptyState title="Tidak ada notifikasi" />}
        <ul className="flex flex-col gap-1.5">
          {data?.data.map((n) => {
            const { icon, bg } = iconFor(n.type)
            return (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => open(n)}
                  className={cx('flex w-full items-center gap-4 rounded-2xl px-4 py-4 text-left transition-colors', n.isRead ? 'hover:bg-[#F8F9FA]' : 'bg-[#F3EEFD] hover:bg-[#EDE9FE]')}
                >
                  <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white', bg)}>{icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#1E293B]">{n.title}</span>
                    <span className="block truncate text-sm text-[#64748B]">{n.message}</span>
                  </span>
                  <span className="shrink-0 text-xs text-[#64748B]">{timeAgo(n.createdAt)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </Card>
    </Page>
  )
}
