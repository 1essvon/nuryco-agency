import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useAuth } from '@/contexts/useAuth'
import { calendarApi, type CalendarEvent } from '@/services/workflow.service'
import { getProjects } from '@/services/project.service'
import { freelancerPortalService } from '@/services/freelancer-portal.service'
import SelectMenu from '@/components/ui/SelectMenu'
import { Button, Card, ErrorState, LoadingState, Page, PageHeader } from '@/components/ui/kit'
import { cx } from '@/lib/cx'

const STATE_STYLE: Record<string, string> = {
  SAFE: 'bg-[#D1FAE5] text-[#047857]',
  NEAR: 'bg-[#FEF3C7] text-[#B45309]',
  CRITICAL: 'bg-[#FFE4E6] text-[#BE123C]',
  OVERDUE: 'bg-[#E11D48] text-white',
  NONE: 'bg-[#E5E7EB] text-[#475569]',
}
const DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

/** FH-05 / MH-05 / FR-06 Kalender (UC-08). Colours: aman, mendekati, kritis, terlambat. */
export default function CalendarPage() {
  const { user } = useAuth()
  const [cursor, setCursor] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const from = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
  const to = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 23, 59, 59)
  const [projectId, setProjectId] = useState('')
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['calendar', from.toISOString(), projectId],
    queryFn: () => calendarApi.list(from.toISOString(), to.toISOString(), projectId || undefined),
  })
  // UC-08 filter proyek: staff see all active projects, freelancers their own.
  const projectOptions = useQuery({
    queryKey: ['calendar', 'projects', user?.role],
    queryFn: async () => {
      if (user?.role === 'FREELANCER') {
        const tasks = await freelancerPortalService.getTasks()
        return [...new Map(tasks.map((t) => [t.project.id, t.project.name])).entries()].map(([id, name]) => ({ id, name }))
      }
      const res = await getProjects({ limit: 100, status: 'ACTIVE' })
      return res.data.map((p) => ({ id: p.id, name: p.name }))
    },
  })

  const fromTime = from.getTime()
  const cells = useMemo(() => {
    const first = new Date(fromTime)
    const offset = (first.getDay() + 6) % 7
    const start = new Date(first)
    start.setDate(start.getDate() - offset)
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      return d
    })
  }, [fromTime])

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const e of data ?? []) {
      const k = key(new Date(e.date))
      map.set(k, [...(map.get(k) ?? []), e])
    }
    return map
  }, [data])

  const detailPath = (id: string) => (user?.role === 'FREELANCER' ? `/freelancer/tasks/${id}` : `/tasks/${id}`)
  const [today] = useState(() => key(new Date()))
  const monthLabel = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(cursor)

  return (
    <Page>
      <PageHeader
        title={user?.role === 'FREELANCER' ? 'Kalender Saya' : 'Kalender Konten'}
        subtitle="Tenggat produksi dan jadwal posting"
      />
      <Card className="p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button variant="ghost" aria-label="Bulan sebelumnya" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}>
              <ChevronLeft size={18} />
            </Button>
            <h2 className="min-w-40 text-center text-lg font-bold capitalize text-[#1E293B]">{monthLabel}</h2>
            <Button variant="ghost" aria-label="Bulan berikutnya" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}>
              <ChevronRight size={18} />
            </Button>
          </div>
          <SelectMenu
            label="Filter proyek"
            heading="Proyek"
            searchable
            value={projectId}
            onChange={setProjectId}
            options={[{ value: '', label: 'Semua Proyek' }, ...(projectOptions.data ?? []).map((p) => ({ value: p.id, label: p.name }))]}
          />
          <div className="flex flex-wrap gap-3 text-xs">
            {[
              ['SAFE', 'Aman'],
              ['NEAR', 'Mendekati'],
              ['CRITICAL', 'Kritis'],
              ['OVERDUE', 'Terlambat'],
            ].map(([s, l]) => (
              <span key={s} className="flex items-center gap-1.5">
                <span className={cx('h-3 w-3 rounded', STATE_STYLE[s])} /> {l}
              </span>
            ))}
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border-2 border-dashed border-[#6C2BD9]" /> Jadwal posting
            </span>
          </div>
        </div>
        {isLoading && <LoadingState />}
        {isError && <ErrorState message="Gagal memuat kalender." onRetry={() => refetch()} />}
        {data && (
          <div className="grid grid-cols-7 gap-1 overflow-x-auto text-xs">
            {DAYS.map((d) => (
              <div key={d} className="py-2 text-center font-semibold uppercase text-[#64748B]">{d}</div>
            ))}
            {cells.map((d) => {
              const events = byDay.get(key(d)) ?? []
              const inMonth = d.getMonth() === cursor.getMonth()
              return (
                <div key={d.toISOString()} className={cx('min-h-24 rounded-xl border border-[#F1F3F5] p-1.5', !inMonth && 'bg-[#F8F9FA] opacity-60', key(d) === today && 'border-[#6C2BD9]')}>
                  <p className="mb-1 text-right font-semibold text-[#475569]">{d.getDate()}</p>
                  <div className="flex flex-col gap-1">
                    {events.slice(0, 3).map((e) => (
                      <Link
                        key={e.taskId + e.kind}
                        to={detailPath(e.taskId)}
                        title={`${e.kind === 'POSTING' ? 'Posting' : 'Tenggat'}: ${e.title}`}
                        className={cx(
                          'truncate rounded-md px-1.5 py-0.5 font-medium',
                          e.kind === 'POSTING' ? 'border border-dashed border-[#6C2BD9] bg-white text-[#6C2BD9]' : STATE_STYLE[e.status === 'COMPLETED' ? 'SAFE' : e.deadlineState],
                        )}
                      >
                        {e.kind === 'POSTING' ? '📣 ' : ''}
                        {e.title}
                      </Link>
                    ))}
                    {events.length > 3 && <span className="text-[#64748B]">+{events.length - 3} lainnya</span>}
                  </div>
                </div>
              )
            })}
          </div>
        )}
        {data?.length === 0 && <p className="mt-4 text-center text-sm text-[#64748B]">Tidak ada tenggat bulan ini.</p>}
      </Card>
    </Page>
  )
}
