import { useSlowPending } from '@/hooks/useSlowPending'

/**
 * Shown under a save button after ~15 s of waiting: in the artifact claude.ai may be asking
 * the user to authorize the write. Keep the button disabled meanwhile (a second click would
 * make a duplicate). Only in the artifact runtime unless `enabled` says otherwise.
 */
export function PendingNotice({
  pending,
  enabled = import.meta.env.VITE_RUNTIME === 'artifact',
}: {
  pending: boolean
  enabled?: boolean
}) {
  const slow = useSlowPending(pending && enabled)
  if (!slow) return null
  return (
    <p role="status" className="text-xs text-amber-400">
      In attesa di risposta: claude.ai potrebbe chiederti di autorizzare il salvataggio.
    </p>
  )
}
