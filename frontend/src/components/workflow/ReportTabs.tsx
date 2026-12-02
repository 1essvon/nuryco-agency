import { useLocation, useNavigate } from 'react-router-dom'
import { Tabs } from '@/components/ui/kit'

/** "Laporan Progres | Rekap Gaji dan Kinerja" tabs (MH-16 / FH-15). */
export default function ReportTabs() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const value = pathname.startsWith('/payroll') ? '/payroll' : '/reports'
  return (
    <Tabs<string>
      value={value}
      onChange={(v) => navigate(v)}
      items={[
        { value: '/reports', label: 'Laporan Progres' },
        { value: '/payroll', label: 'Rekap Gaji dan Kinerja' },
      ]}
    />
  )
}
