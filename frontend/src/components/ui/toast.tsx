import { useCallback, useState, type ReactNode } from 'react'
import { CheckCircle2, XCircle } from 'lucide-react'
import { ToastContext, type ToastKind } from './toast-context'

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ kind: ToastKind; message: string; id: number } | null>(null)
  const show = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = Date.now()
    setToast({ kind, message, id })
    window.setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 3500)
  }, [])
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-[60] flex w-[min(560px,calc(100vw-32px))] -translate-x-1/2 items-center gap-3 rounded-2xl bg-[#1E293B] px-5 py-4 text-sm font-semibold text-white shadow-xl"
        >
          {toast.kind === 'success' ? <CheckCircle2 className="text-[#34D399]" size={20} /> : <XCircle className="text-[#FB7185]" size={20} />}
          {toast.message}
        </div>
      )}
    </ToastContext.Provider>
  )
}
