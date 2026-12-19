import { useEffect, useState } from 'react'

export const SLOW_PENDING_MS = 15_000

/** True once `pending` has lasted `ms` without finishing; false again as soon as it ends. */
export function useSlowPending(pending: boolean, ms: number = SLOW_PENDING_MS): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!pending) {
      setSlow(false)
      return
    }
    const t = setTimeout(() => setSlow(true), ms)
    return () => clearTimeout(t)
  }, [pending, ms])
  return pending && slow
}
