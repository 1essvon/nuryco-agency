import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCheck, CheckCircle2, ClipboardCheck, Clock3, LifeBuoy } from 'lucide-react'
import { useAuth } from '@/contexts/useAuth'
import { getDashboardSummary } from '@/services/dashboard.service'
import { escalationApi, kanbanApi, type KanbanTask } from '@/services/workflow.service'
import { getReviews } from '@/services/review.service'
import { Button, Card, Chip, ErrorState, LoadingState, Page, PageHeader } from '@/components/ui/kit'
import OnboardingGuide from '@/components/workflow/OnboardingGuide'
import AvatarStack from '@/components/workflow/AvatarStack'
import { fmtDate, hLabel } from '@/lib/format'

const COLUMNS = [
  { key: 'TODO', label: 'Belum Dikerjakan' },
  { key: 'IN_PROGRESS', label: 'Sedang Dikerjakan' },
  { key: 'REVIEW', label: 'Menunggu Review' },
  { key: 'COMPLETED', label: 'Selesai' },
] as const

const BRANCH_TINTS = ['#BDA6F8', '#9AD0F2', '#F9A8D4', '#86E3CF']

function RowIcon({ task }: { task: KanbanTask }) {
  if (task.status === 'COMPLETED') return <CheckCheck size={16} className="text-[#047857]" />
  if (task.flags.isAtRisk) return <AlertTriangle size={16} className="text-[#BE123C]" />
  if (task.flags.deadlineState === 'NEAR') return <Clock3 size={16} className="text-[#B45309]" />
  return <CheckCircle2 size={16} className="text-[#047857]" />
}

function rowTone(task: KanbanTask) {
  if (task.status === 'COMPLETED') return 'text-[#047857]'
  if (task.flags.deadlineState === 'CRITICAL' || task.flags.deadlineState === 'OVERDUE') return 'text-[#BE123C]'
  if (task.flags.deadlineState === 'NEAR') return 'text-[#B45309]'
  return 'text-[#047857]'
}

/** FH-02 Dasbor Founder / MH-02 Dasbor Status Proyek (UC-07). */
export default function DashboardPage() {
  const { user } = useAuth()
  const summary = useQuery({ queryKey: ['dashboard-summary'], queryFn: getDashboardSummary })
  const tasks = useQuery({ queryKey: ['kanban', 'dashboard'], queryFn: () => kanbanApi.list({}) })
  const escalations = useQuery({ queryKey: ['escalations', 'dashboard'], queryFn: () => escalationApi.list() })
  const reviews = useQuery({ queryKey: ['reviews', 'pending', 'dashboard'], queryFn: () => getReviews({ status: 'PENDING', limit: 3 }) })

  const ts = summary.data?.taskSummary
  const title = user?.role === 'MANAGEMENT' ? 'Dasbor Status Proyek' : 'Dasbor'

  return (
    <Page>
      <OnboardingGuide />
      <PageHeader title={title} subtitle="Pantau status proyek, tugas berisiko, dan review yang menunggu Anda" />

      {summary.isLoading && <LoadingState />}
      {summary.isError && <ErrorState message="Gagal memuat data dasbor." onRetry={() => summary.refetch()} />}

      {ts && (
        <div className="relative flex flex-wrap items-center gap-3 overflow-hidden rounded-2xl border-[1.5px] border-[#E01F47]/35 bg-[#FFF5F5] py-2.5 pl-6 pr-4">
          <span className="absolute inset-y-0 left-0 w-1.5 bg-[#E01F47]" />
          <span className="mr-2 text-sm font-bold text-[#E01F47]">Perlu perhatian hari ini</span>
          {/* UC-07: every number opens the Kanban with the matching filter. */}
          <Link to="/monitoring?flag=atRisk">
            <Chip tone="urgent" icon={<AlertTriangle size={14} />}>{ts.atRisk} Berisiko</Chip>
          </Link>
          <Link to="/monitoring?flag=help">
            <Chip tone="warning" icon={<LifeBuoy size={14} />}>{ts.helpNeeded} Butuh Bantuan</Chip>
          </Link>
          <Link to="/monitoring?flag=noUpdate">
            <Chip tone="draft" icon={<Clock3 size={14} />}>{ts.noUpdate} Tanpa Pembaruan</Chip>
          </Link>
          {ts.revisionExcess > 0 && (
            <Link to="/monitoring?flag=revisionExcess">
              <Chip tone="urgent">{ts.revisionExcess} Revisi berlebih</Chip>
            </Link>
          )}
        </div>
      )}

      {summary.data && (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
          {summary.data.projects.slice(0, 4).map((p, i) => (
            <Link key={p.id} to={`/monitoring?projectId=${p.id}`} className="rounded-[24px] bg-white p-1.5 shadow-[0_4px_16px_rgba(30,41,59,0.06)]">
              <div className="flex items-start justify-between px-3.5 pt-2">
                <div>
                  <p className="text-[32px] font-bold leading-tight text-[#1E293B]">{p.totalTasks}</p>
                  <p className="text-xs font-medium text-[#64748B]">konten · {p.freelancers.length} freelancer</p>
                </div>
                <span className="flex flex-col items-end gap-1">
                  <AvatarStack people={p.freelancers} />
                  {p.isAtRisk && <Chip tone="urgent">Berisiko</Chip>}
                </span>
              </div>
              <div className="mt-3 rounded-[18px] px-3.5 py-3" style={{ background: `${BRANCH_TINTS[i % 4]}55` }}>
                <p className="truncate text-[15px] font-semibold text-[#6C2BD9]">{p.name}</p>
                <div className="my-2 h-px bg-[#6C2BD9]/20" />
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[#64748B]">Progres produksi</span>
                  <span className="font-bold text-[#1E293B]">{p.progress}%</span>
                </div>
                <div className="mt-2 h-2 rounded bg-white">
                  <div className="h-2 rounded bg-[#4C1D95]" style={{ width: `${p.progress}%` }} />
                </div>
              </div>
            </Link>
          ))}
          {summary.data.projects.length === 0 && (
            <Card className="sm:col-span-2 xl:col-span-4">
              <p className="text-sm text-[#64748B]">Belum ada proyek aktif.</p>
            </Card>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => {
          const list = (tasks.data?.data ?? []).filter((t) => t.flags.column === col.key)
          return (
            <Link key={col.key} to={`/monitoring?column=${col.key}`} className="block">
              <Card className="h-full">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-[#1E293B]">{col.label}</p>
                  <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-[#F3EEFD] px-2 text-xs font-semibold text-[#6C2BD9]">
                    {ts?.columns[col.key] ?? list.length}
                  </span>
                </div>
                <div className="mt-3 flex flex-col gap-2">
                  {list.slice(0, 3).map((t) => (
                    <div key={t.id} className="flex h-11 items-center gap-2 rounded-2xl bg-[#F8F9FA] px-3">
                      <RowIcon task={t} />
                      <span className="min-w-0 flex-1 truncate text-xs font-medium text-[#1E293B]">{t.title}</span>
                      <span className={`text-xs font-semibold ${rowTone(t)}`}>
                        {t.status === 'COMPLETED' ? 'Selesai' : hLabel(t.flags.daysUntilDeadline) ?? '—'}
                      </span>
                    </div>
                  ))}
                  {!tasks.isLoading && list.length === 0 && <p className="py-3 text-xs text-[#64748B]">Tidak ada tugas.</p>}
                </div>
              </Card>
            </Link>
          )
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="p-6">
          <h2 className="font-semibold text-[#1E293B]">Butuh Bantuan dan Berisiko</h2>
          <div className="mt-5 flex flex-col gap-5">
            {(escalations.data?.data ?? []).slice(0, 3).map((e) => {
              const person = e.helpRequest?.requestedBy.name ?? e.task.assignments[0]?.user.name ?? '—'
              const tone = e.type === 'HELP_REQUEST' ? 'bg-[#F59E0B]' : e.type === 'NO_UPDATE' ? 'bg-[#8B5CF6]' : 'bg-[#E11D48]'
              const Icon = e.type === 'HELP_REQUEST' ? LifeBuoy : e.type === 'NO_UPDATE' ? Clock3 : AlertTriangle
              const detail =
                e.type === 'HELP_REQUEST' ? 'butuh bantuan' : e.type === 'NO_UPDATE' ? 'tanpa pembaruan' : e.type === 'AT_RISK' ? 'berisiko telat' : `revisi ${e.task.revisionCount} kali`
              return (
                <div key={e.id} className="flex items-center gap-4">
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white ${tone}`}>
                    <Icon size={22} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#1E293B]">{e.task.title}</p>
                    <p className="truncate text-xs text-[#64748B]">
                      {person} · {e.task.project.branch?.name ?? e.task.project.name} · {detail}
                    </p>
                  </div>
                  <Link to={`/tasks/${e.task.id}`}>
                    <Button variant={e.type === 'HELP_REQUEST' ? 'primary' : 'outline'} className="w-24">
                      {e.type === 'HELP_REQUEST' ? 'Takeover' : 'Buka'}
                    </Button>
                  </Link>
                </div>
              )
            })}
            {escalations.data?.data.length === 0 && <p className="text-sm text-[#64748B]">Tidak ada eskalasi terbuka.</p>}
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold text-[#1E293B]">Menunggu review Anda</h2>
          <div className="mt-5 flex flex-col gap-5">
            {(reviews.data?.data ?? []).map((s) => (
              <div key={s.id} className="flex items-center gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#EDE9FE] text-[#6D28D9]">
                  <ClipboardCheck size={22} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#1E293B]">{s.task.title}</p>
                  <p className="truncate text-xs text-[#64748B]">
                    {s.submittedBy.name} · {fmtDate(s.submittedAt)}
                  </p>
                </div>
                <Link to={`/tasks/${s.taskId}`}>
                  <Button variant="outline" className="w-24">Tinjau</Button>
                </Link>
              </div>
            ))}
            {reviews.data?.data.length === 0 && <p className="text-sm text-[#64748B]">Tidak ada draft yang menunggu.</p>}
          </div>
        </Card>
      </div>

    </Page>
  )
}
