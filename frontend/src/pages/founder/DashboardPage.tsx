import { useQuery } from '@tanstack/react-query'
import Header from '@/components/dashboard/Header'
import ProjectSummaryCards from '@/components/dashboard/ProjectSummaryCards'
import ProjectMonitoringList from '@/components/dashboard/ProjectMonitoringList'
import ProjectProgressChart from '@/components/dashboard/ProjectProgressChart'
import { getDashboardSummary } from '@/services/dashboard.service'

export default function DashboardPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: getDashboardSummary,
  })

  return (
    <div className="min-h-full p-6 lg:p-8">
      <Header />

      <div className="mt-8 space-y-6">
        {isLoading && (
          <div className="rounded-2xl border border-[#E9E7EF] bg-white p-8 text-center">
            <p className="text-sm text-[#64748B]">
              Memuat data dashboard...
            </p>
          </div>
        )}

        {isError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
            <p className="font-medium text-red-600">
              Gagal memuat data dashboard
            </p>
            <p className="mt-1 text-sm text-red-500">
              Periksa koneksi backend dan coba muat ulang halaman.
            </p>
          </div>
        )}

        {data && (
          <>
            <ProjectSummaryCards summary={data.summary} />

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <ProjectProgressChart projects={data.projects} />
              <ProjectMonitoringList projects={data.projects} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}