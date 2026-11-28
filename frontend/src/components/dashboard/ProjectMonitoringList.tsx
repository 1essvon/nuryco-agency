import { ArrowUpRight, CircleAlert } from 'lucide-react'
import type { DashboardProject } from '@/services/dashboard.service'

interface ProjectMonitoringListProps {
  projects: DashboardProject[]
}

export default function ProjectMonitoringList({
  projects,
}: ProjectMonitoringListProps) {
  const formatDeadline = (date: string | null) => {
    if (!date) return 'Belum ditentukan'

    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(date))
  }

  return (
    <section className="rounded-2xl border border-[#E9E7EF] bg-white p-5 lg:p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="font-[Montserrat,sans-serif] text-lg font-bold text-[#1E293B]">
            Pemantauan Proyek
          </h2>

          <p className="mt-1 font-[Montserrat,sans-serif] text-xs text-[#64748B]">
            Ringkasan progres proyek aktif
          </p>
        </div>

        <button
          type="button"
          className="flex items-center gap-1 font-[Montserrat,sans-serif] text-xs font-semibold text-[#7C3AED] transition-colors hover:text-[#5B21B6]"
        >
          Lihat Semua
          <ArrowUpRight size={16} />
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-xl border border-[#F1F0F5] p-8 text-center">
          <p className="font-[Montserrat,sans-serif] text-sm text-[#64748B]">
            Belum ada proyek aktif.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {projects.map((project) => {
            const isAtRisk = project.isAtRisk

            const status = isAtRisk
              ? 'Perlu Perhatian'
              : 'Berjalan'

            const statusColor = isAtRisk
              ? '#D97706'
              : '#2563EB'

            const statusBg = isAtRisk
              ? '#FEF3C7'
              : '#DBEAFE'

            return (
              <div
                key={project.id}
                className="rounded-xl border border-[#F1F0F5] p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="font-[Montserrat,sans-serif] text-sm font-semibold text-[#1E293B]">
                      {project.name}
                    </h3>

                    <p className="mt-1 font-[Montserrat,sans-serif] text-xs text-[#94A3B8]">
                      {project.client}
                    </p>
                  </div>

                  <span
                    className="w-fit rounded-full px-3 py-1 font-[Montserrat,sans-serif] text-xs font-semibold"
                    style={{
                      color: statusColor,
                      backgroundColor: statusBg,
                    }}
                  >
                    {status}
                  </span>
                </div>

                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-[Montserrat,sans-serif] text-xs font-medium text-[#64748B]">
                      Progres
                    </span>

                    <span className="font-[Montserrat,sans-serif] text-xs font-bold text-[#1E293B]">
                      {project.progress}%
                    </span>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-[#F1F0F5]">
                    <div
                      className="h-full rounded-full bg-[#8B5CF6] transition-all"
                      style={{ width: `${project.progress}%` }}
                    />
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="font-[Montserrat,sans-serif] text-xs text-[#94A3B8]">
                    Tenggat: {formatDeadline(project.endDate)}
                  </span>

                  {isAtRisk && (
                    <span className="flex items-center gap-1 font-[Montserrat,sans-serif] text-xs font-medium text-[#D97706]">
                      <CircleAlert size={14} />
                      Perlu ditinjau
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}