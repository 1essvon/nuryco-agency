import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { PayrollAdjustment } from '@/services/workflow.service'

type Map = Record<string, PayrollAdjustment>

/**
 * Unsaved adjustments for a month, shared between the recap table and the
 * freelancer detail page (client-side only until "Simpan Rekap").
 */
export function usePayrollAdjustments(period: string) {
  const qc = useQueryClient()
  const key = ['payroll-adjustments', period]
  const { data } = useQuery<Map>({ queryKey: key, queryFn: () => ({}), staleTime: Infinity, gcTime: Infinity })
  const adjustments = data ?? {}
  const set = (freelancerId: string, value: PayrollAdjustment | null) => {
    const next = { ...(qc.getQueryData<Map>(key) ?? {}) }
    if (value && value.amount !== 0) next[freelancerId] = value
    else delete next[freelancerId]
    qc.setQueryData(key, next)
  }
  const clear = () => qc.setQueryData(key, {})
  return { adjustments, set, clear }
}
