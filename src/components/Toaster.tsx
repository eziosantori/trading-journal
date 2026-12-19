import { useEffect } from 'react'
import { X } from 'lucide-react'
import { useToastStore, type Toast } from '@/lib/toastStore'

const DURATION_MS = 10_000

function ToastItem({ toast }: { toast: Toast }) {
  const dismiss = useToastStore((s) => s.dismiss)
  useEffect(() => {
    const t = setTimeout(() => dismiss(toast.id), DURATION_MS)
    return () => clearTimeout(t)
  }, [toast.id, dismiss])

  return (
    <div
      role="alert"
      className="pointer-events-auto flex items-start gap-3 rounded-md border border-red-500/50 bg-card px-4 py-3 text-sm shadow-lg"
    >
      {/* Plain text child: never interpreted as markup */}
      <p className="flex-1 break-words text-red-400">{toast.message}</p>
      <button
        type="button"
        aria-label="Chiudi"
        onClick={() => dismiss(toast.id)}
        className="text-muted-foreground hover:text-foreground"
      >
        <X size={14} />
      </button>
    </div>
  )
}

/** Mounted once; sits above dialogs (z-50). */
export default function Toaster() {
  const toasts = useToastStore((s) => s.toasts)
  return (
    <div data-toaster className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  )
}
