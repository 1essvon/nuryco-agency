
import { Outlet } from 'react-router-dom'
import Sidebar from '@/components/dashboard/Sidebar'

export default function DashboardLayout() {
  return (
    <main className="min-h-screen bg-[#F3EEFD] p-0 font-[Montserrat,sans-serif] md:p-5 lg:p-10">
      {/* Main Shell */}
      <div className="mx-auto flex min-h-screen max-w-[1440px] overflow-hidden bg-[#F8F9FA] md:min-h-[calc(100vh-40px)] md:rounded-[32px] lg:min-h-[calc(100vh-80px)]">
        {/* Sidebar */}
        <Sidebar />

        {/* Main Content */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <Outlet />
          </div>
        </section>
      </div>
    </main>
  )
}
