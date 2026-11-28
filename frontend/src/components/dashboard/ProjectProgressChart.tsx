import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import type { DashboardProject } from '@/services/dashboard.service'

interface ProjectProgressChartProps {
  projects: DashboardProject[]
}

export default function ProjectProgressChart({
  projects,
}: ProjectProgressChartProps) {
  const projectData = projects.map((project) => ({
    name: project.name,
    progress: project.progress,
  }))

  return (
    <section className="rounded-2xl border border-[#E9E7EF] bg-white p-5 lg:p-6">
      <div className="mb-6">
        <h2 className="font-[Montserrat,sans-serif] text-lg font-bold text-[#1E293B]">
          Progres Proyek
        </h2>

        <p className="mt-1 font-[Montserrat,sans-serif] text-xs text-[#64748B]">
          Persentase penyelesaian setiap proyek
        </p>
      </div>

      {projects.length === 0 ? (
        <div className="flex h-[280px] items-center justify-center">
          <p className="font-[Montserrat,sans-serif] text-sm text-[#64748B]">
            Belum ada data progres proyek.
          </p>
        </div>
      ) : (
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={projectData}
              layout="vertical"
              margin={{
                top: 5,
                right: 20,
                left: 10,
                bottom: 5,
              }}
            >
              <CartesianGrid
                stroke="#F1F0F5"
                strokeDasharray="3 3"
                horizontal={false}
              />

              <XAxis
                type="number"
                domain={[0, 100]}
                tickFormatter={(value) => `${value}%`}
                tick={{ fontSize: 11, fill: '#94A3B8' }}
                axisLine={false}
                tickLine={false}
              />

              <YAxis
                type="category"
                dataKey="name"
                width={110}
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
              />

              <Tooltip
                formatter={(value) => [`${value}%`, 'Progres']}
                cursor={{ fill: '#F8F7FC' }}
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #E9E7EF',
                  fontSize: '12px',
                }}
              />

              <Bar
                dataKey="progress"
                fill="#8B5CF6"
                radius={[0, 6, 6, 0]}
                barSize={20}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}