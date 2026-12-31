'use client'

import { useEffect } from 'react'
import { fetchKeepingSession } from '@/lib/session-fetch'

/**
 * A phone that slept, or a tab left in the background, comes back with an expired sign-in ticket (they last a minute,
 * and the browser stops renewing them). Until it is renewed every request is turned away, so the first upload, or
 * exam answer, after a pause failed. This renews the ticket and sends the request again, for every /api call.
 */
export function SessionKeeper() {
  useEffect(() => {
    const plain = window.fetch
    window.fetch = fetchKeepingSession(plain, window.location.origin, async () => {
      const clerk = (window as { Clerk?: { session?: { getToken: (o?: { skipCache?: boolean }) => Promise<string | null> } | null } }).Clerk
      return !!(await clerk?.session?.getToken({ skipCache: true }).catch(() => null))
    })
    return () => {
      window.fetch = plain
    }
  }, [])
  return null
}
