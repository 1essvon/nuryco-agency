import {
  FolderKanban,
  Activity,
  CircleCheck,
  AlertTriangle,
} from 'lucide-react'
import type { DashboardSummary } from '@/services/dashboard.service'

interface ProjectSummaryCardsProps {
  summary: DashboardSummary
}

export default function ProjectSummaryCards({
  summary,
}: ProjectSummaryCardsProps) {
  const summaryCards = [
    {
      title: 'Total Proyek',
      value: summary.totalProjects,
      description: 'Seluruh proyek',
      icon: FolderKanban,
      iconColor: '#7C3AED',
      iconBg: '#EDE9FE',
    },
    {
      title: 'Proyek Berjalan',
      value: summary.activeProjects,
      description: 'Sedang dikerjakan',
      icon: Activity,
      iconColor: '#2563EB',
      iconBg: '#DBEAFE',
    },
    {
      title: 'Proyek Selesai',
      value: summary.completedProjects,
      description: 'Telah diselesaikan',
      icon: CircleCheck,
      iconColor: '#059669',
      iconBg: '#D1FAE5',
    },
    {
      title: 'Proyek Berisiko',
      value: summary.atRiskProjects,
      description: 'Perlu perhatian',
      icon: AlertTriangle,
      iconColor: '#D97706',
      iconBg: '#FEF3C7',
    },
  ]

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {summaryCards.map((card) => {
        const Icon = card.icon

        return (
          <div
            key={card.title}
            className="rounded-2xl border border-[#E9E7EF] bg-white p-5 shadow-sm"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="font-[Montserrat,sans-serif] text-sm font-medium text-[#64748B]">
                  {card.title}
                </p>

                <h2 className="mt-3 font-[Montserrat,sans-serif] text-3xl font-bold text-[#1E293B]">
                  {card.value}
                </h2>
              </div>

              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl"
                style={{ backgroundColor: card.iconBg }}
              >
                <Icon
                  size={22}
                  strokeWidth={2}
                  style={{ color: card.iconColor }}
                />
              </div>
            </div>

            <p className="mt-3 font-[Montserrat,sans-serif] text-xs font-medium text-[#94A3B8]">
              {card.description}
            </p>
          </div>
        )
      })}
    </div>
  )
}