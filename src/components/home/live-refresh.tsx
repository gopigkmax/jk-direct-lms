'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** Re-reads Home's server data every few minutes while the tab is visible, so the news stays live. */
export function LiveRefresh({ everyMs = 3 * 60_000 }: { everyMs?: number }) {
  const router = useRouter()
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, everyMs)
    return () => clearInterval(t)
  }, [router, everyMs])
  return null
}
