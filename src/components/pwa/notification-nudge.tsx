'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Bell, X } from 'lucide-react'
import {
  enablePush,
  notificationPermission,
  pushNudgeSnoozed,
  pushOffered,
  pushSupport,
  snoozePushNudge,
} from '@/modules/push/client/push-client'
import { BottomBanner, bannerActionClass } from './bottom-banner'
import { COPY } from './notifications-toggle'

/** Same pause as the install hint: after the screen they opened has been read. */
const DEFAULT_DELAY_MS = 4000

/**
 * "Turn on notifications", asked once, only of people who have something to
 * receive — today, whoever can see the MetaBuilder chat (the server asks
 * MetaBuilder). Everyone else still has the switch in the menu.
 *
 * Takes the banner slot only when the install hint doesn't want it, and only
 * where turning it on can actually work: on an iPhone that means inside the
 * installed app, which is also exactly when the install hint steps aside.
 * The browser's own permission dialog opens from the button tap, never on load.
 */
export function NotificationNudge({ delayMs = DEFAULT_DELAY_MS }: { delayMs?: number }) {
  const pathname = usePathname()
  const [offered, setOffered] = useState(false)
  const [closed, setClosed] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      if (pushSupport() !== 'supported') return
      if (notificationPermission() !== 'default') return
      if (pushNudgeSnoozed()) return
      void pushOffered().then((offer) => {
        if (!cancelled && offer) setOffered(true)
      })
    }, delayMs)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [delayMs])

  if (!offered || closed || pathname === '/install') return null

  const onSnooze = () => {
    snoozePushNudge()
    setClosed(true)
  }

  return (
    <BottomBanner>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
          <Bell className="size-4 text-primary" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug text-pretty">{COPY.nudgeTitle}</p>
          <p className="mt-1 text-[13px] leading-snug text-pretty text-muted-foreground">
            {COPY.nudgeBody}
          </p>
        </div>
        <button
          type="button"
          aria-label="Not now"
          title="Not now"
          onClick={onSnooze}
          className="-mr-1.5 -mt-1.5 shrink-0 rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
      <button
        type="button"
        disabled={busy}
        className={bannerActionClass}
        onClick={async () => {
          setBusy(true)
          try {
            const result = await enablePush()
            // Dismissed the browser's dialog without choosing: ask again later,
            // not on the very next page.
            if (result === 'dismissed') snoozePushNudge()
          } catch {
            snoozePushNudge()
          } finally {
            setBusy(false)
            setClosed(true)
          }
        }}
      >
        {busy ? COPY.working : COPY.nudgeAction}
      </button>
    </BottomBanner>
  )
}
