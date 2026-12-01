'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { RefreshCw } from 'lucide-react'
import {
  isStaleBuild,
  readServedBuildId,
  VERSION_ENDPOINT,
  VERSION_POLL_INTERVAL_MS,
} from '@/modules/pwa/app-version'
import { BottomBanner, bannerActionClass } from './bottom-banner'
import { InstallNudge } from './install-nudge'

/**
 * "A new version is available" — and a button that gets it.
 *
 * This is not a nicety. Installed on a home screen, the app resumes from
 * memory and keeps running the bundle it last loaded; without an explicit way
 * to move on, a fix can be requested, reviewed, merged and deployed and never
 * reach the phone it was built for, with everything looking like it shipped.
 *
 * How it knows: the page was server-rendered by a process with a build id, and
 * `/api/version` says which build is being served *now*. Two different ids mean
 * the page is old.
 *
 * Deliberately NOT built on the service worker's `waiting` registration. Two reasons, either of which is fatal on
 * its own: `public/sw.js` is byte-identical from one deploy to the next, so the
 * browser never installs a new worker and no update event fires at all; and it
 * calls `skipWaiting()` during install, so even when one does there is no
 * waiting worker left to detect. Fixing both would mean stamping the worker per
 * build AND making it wait — which buys iOS's refusal to hand over to a new
 * worker while any tab is open, and a reload does not count as closing one.
 * That is a much worse problem than the one being solved. The version poll
 * needs none of it and is right on every platform.
 *
 * Which also makes taking the update trivial: navigations are network-first in
 * the service worker and Next's assets are content-hashed, so a plain reload
 * genuinely lands on the new build. No worker to coax, nothing to unregister.
 *
 * Sticky — no auto-dismiss and no "later". The only way past it is to take the
 * update, which is the behaviour you want from something that silently rots.
 *
 * It also owns the one banner slot at the bottom of the screen and hands it to
 * the install hint whenever there is no update waiting. Both are fixed to the
 * same corner, so without a single owner they would overlap; and of the two, a
 * stale build is the one worth interrupting for.
 */

/**
 * `navigator.onLine`, as an external store.
 *
 * The button has to refuse while offline (see below), and connectivity is a
 * browser fact that changes under us — the textbook case for subscribing to it
 * rather than copying it into state. The server snapshot is `true` so the
 * markup matches: a server render has no opinion about the client's network.
 */
const subscribeOnline = (onChange: () => void) => {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

/**
 * Ask the server which build it is on. `null` for every kind of "don't know".
 *
 * `cache: 'no-store'` as well as the endpoint's own header: a bfcache restore
 * or an over-eager intermediary answering from its own copy would report the
 * build that was current when it cached, which is the exact staleness this
 * exists to detect. A failure is silent — a check on a dead network is not an
 * error worth surfacing, it just means we try again next time.
 */
async function fetchServedBuildId(): Promise<string | null> {
  try {
    const response = await fetch(VERSION_ENDPOINT, { cache: 'no-store' })
    if (!response.ok) return null
    return readServedBuildId(await response.json())
  } catch {
    return null
  }
}

export function UpdatePrompt({ buildId }: { buildId: string }) {
  const [servedBuildId, setServedBuildId] = useState<string | null>(null)
  const [updating, setUpdating] = useState(false)
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  )

  useEffect(() => {
    // Guards a state update arriving after the shell has gone — a poll started
    // just before a sign-out would otherwise land on an unmounted component.
    let live = true
    const check = () => {
      void fetchServedBuildId().then((served) => {
        if (live && served) setServedBuildId(served)
      })
    }

    check()
    const interval = window.setInterval(check, VERSION_POLL_INTERVAL_MS)
    // Coming back to the foreground is the moment that actually matters: it is
    // how a home-screen app resumed after a week finds out it is behind.
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') check()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      live = false
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  if (!isStaleBuild(buildId, servedBuildId)) return <InstallNudge />

  // The label flipping to "Updating…" is not decoration: with no feedback at
  // all, a tap that reached the button and a tap that missed it look identical,
  // which is what makes this class of bug so hard to report.
  const takeUpdate = () => {
    setUpdating(true)
    window.location.reload()
  }

  return (
    <BottomBanner>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
          <RefreshCw className={`size-4 text-primary ${updating ? 'animate-spin' : ''}`} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug text-pretty">A new version is available</p>
          <p className="mt-1 text-[13px] leading-snug text-pretty text-muted-foreground">
            {online
              ? 'Takes a second — the app will reload itself.'
              : 'Waiting for a connection before it can update.'}
          </p>
        </div>
      </div>
      {/* Reloading offline replaces a stale app with the offline page, which is
          strictly worse. Better to sit here and wait for the network. */}
      <button type="button" onClick={takeUpdate} disabled={updating || !online} className={bannerActionClass}>
        {updating ? 'Updating…' : 'Update'}
      </button>
    </BottomBanner>
  )
}
