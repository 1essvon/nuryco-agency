import {
  CalendarDays,
  CircleHelp,
  CircleUserRound,
} from 'lucide-react'
import type { MonitoringTask } from '@/services/monitoring.service'

interface MonitoringKanbanProps {
  tasks: MonitoringTask[]
}

const columns = [
  {
    id: 'TODO',
    title: 'Belum Dimulai',
    statuses: ['TODO'],
    color: '#64748B',
    bg: '#F1F5F9',
  },
  {
    id: 'IN_PROGRESS',
    title: 'Sedang Dikerjakan',
    statuses: ['IN_PROGRESS'],
    color: '#6C2BDA',
    bg: '#F3EEFD',
  },
  {
    id: 'REVIEW',
    title: 'Review',
    statuses: ['REVIEW', 'REVISION'],
    color: '#D97706',
    bg: '#FEF3C7',
  },
  {
    id: 'COMPLETED',
    title: 'Selesai',
    statuses: ['COMPLETED'],
    color: '#16A34A',
    bg: '#DCFCE7',
  },
] as const

function formatDeadline(deadline: string | null) {
  if (!deadline) return 'Tanpa deadline'

  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(deadline))
}

function MonitoringTaskCard({ task }: { task: MonitoringTask }) {
  return (
    <article className="relative overflow-hidden rounded-xl border border-[#E9E7EF] bg-white shadow-sm transition-shadow hover:shadow-md">
      <div className="absolute left-0 top-0 h-full w-1 bg-[#6C2BDA]" />

      <div className="p-4 pl-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#F3EEFD] px-2.5 py-1 text-[10px] font-semibold text-[#6C2BDA]">
            {task.project.branch?.name ?? 'Tanpa Cabang'}
          </span>

          <span className="rounded-full bg-[#F1F5F9] px-2.5 py-1 text-[10px] font-medium text-[#64748B]">
            {task.priority}
          </span>
        </div>

        <h3 className="mt-3 line-clamp-2 text-sm font-semibold leading-5 text-[#1E293B]">
          {task.title}
        </h3>

        <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#64748B]">
          {task.description || task.project.name}
        </p>

        <div className="mt-3 flex items-center gap-1.5 text-xs text-[#64748B]">
          <span className="font-medium text-[#475569]">Project:</span>
          <span className="truncate">{task.project.name}</span>
        </div>

        <div className="mt-2 flex items-center gap-1.5 text-xs text-[#64748B]">
          <CircleUserRound size={14} />
          <span className="truncate">
            {task.freelancers.length > 0
              ? task.freelancers.map((freelancer) => freelancer.name).join(', ')
              : 'Belum ditugaskan'}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#F1F0F5] pt-3">
          <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
            <CalendarDays size={14} />
            <span>{formatDeadline(task.deadline)}</span>
          </div>

          {task.hasOpenHelpRequest && (
            <span className="flex items-center gap-1 rounded-full bg-[#FEF2F2] px-2 py-1 text-[10px] font-semibold text-[#DC2626]">
              <CircleHelp size={12} />
              Butuh Bantuan
            </span>
          )}
        </div>
      </div>
    </article>
  )
}

export default function MonitoringKanban({
  tasks,
}: MonitoringKanbanProps) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
      {columns.map((column) => {
        const columnTasks = tasks.filter((task) =>
          column.statuses.includes(task.status as never),
        )

        return (
          <section
            key={column.id}
            className="min-w-0 rounded-2xl bg-[#F1F0F5] p-3"
          >
            <div className="mb-4 flex items-center justify-between gap-2 px-1">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: column.color }}
                />

                <h2 className="truncate text-sm font-semibold text-[#1E293B]">
                  {column.title}
                </h2>
              </div>

              <span
                className="flex h-6 min-w-6 items-center justify-center rounded-full px-2 text-xs font-semibold"
                style={{
                  backgroundColor: column.bg,
                  color: column.color,
                }}
              >
                {columnTasks.length}
              </span>
            </div>

            <div className="space-y-3">
              {columnTasks.map((task) => (
                <MonitoringTaskCard key={task.id} task={task} />
              ))}

              {columnTasks.length === 0 && (
                <div className="rounded-xl border border-dashed border-[#D8D4E2] px-4 py-8 text-center">
                  <p className="text-xs text-[#94A3B8]">
                    Belum ada task
                  </p>
                </div>
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
