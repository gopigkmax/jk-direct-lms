'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'

/**
 * Shown when a dashboard page throws while rendering — instead of Next's bare
 * error screen. The header and nav stay put (this renders inside the layout), so
 * the person can retry or go somewhere else. The real error is logged on the
 * server; `digest` lets you find it in the Railway logs.
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="text-sm text-muted-foreground">
        This page couldn’t load. Try again — if it keeps happening, tell us what you were doing
        {error.digest ? (
          <>
            {' '}
            and quote <code className="rounded bg-muted px-1 py-0.5 text-xs">{error.digest}</code>
          </>
        ) : null}
        .
      </p>
      <Button onClick={reset}>Try again</Button>
    </div>
  )
}
