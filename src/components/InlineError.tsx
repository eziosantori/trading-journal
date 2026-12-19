/**
 * Error message that stays in place (unlike the toast, which disappears after 10 s and is not
 * read by screen readers when it sits outside an open dialog). Plain text, never markup.
 */
export function InlineError({ error }: { error: unknown }) {
  if (error == null) return null
  const message = error instanceof Error && error.message ? error.message : String(error)
  return (
    <p role="alert" className="break-words rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-400">
      {message}
    </p>
  )
}
