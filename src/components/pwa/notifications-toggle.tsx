'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Bell, BellOff, BellRing } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useHydrated } from './use-hydrated'
import {
  currentSubscription,
  disablePush,
  enablePush,
  notificationPermission,
  pushSupport,
  syncPushSubscription,
} from '@/modules/push/client/push-client'

/** Every string the notification switch and nudge show, in one place to reword. */
export const COPY = {
  turnOn: 'Turn on notifications',
  on: 'Notifications on',
  turnOff: 'Turn off',
  working: 'One moment…',
  blocked: 'Notifications are blocked — allow them in your browser or phone settings',
  installFirst: 'Add to home screen to get notifications',
  failed: 'Couldn’t turn notifications on',
  nudgeTitle: 'Get notified about your requests',
  nudgeBody: 'Hear when a change you asked for in the MetaBuilder chat is ready or live.',
  nudgeAction: 'Turn on notifications',
} as const

/** What the switch shows. `null` from the device = not read yet. */
type Subscribed = 'on' | 'off' | 'blocked'
type Busy = 'working' | null

const rowClass =
  'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors'

/**
 * This device's notifications switch. Lives on /install ("This device"), which
 * the account menu links to — move it wherever the app keeps per-device
 * settings.
 *
 * A quiet switch rather than a prompt: today the only notifications are the
 * MetaBuilder chat's news about a change request the person filed, and most of
 * the team never files one. Nobody should be asked for a permission the app has
 * no use for yet.
 */
export function NotificationsToggle({ onDone }: { onDone?: () => void }) {
  const hydrated = useHydrated()
  // Platform support is known the moment we hydrate; whether this device holds a
  // subscription (and what the permission is) is read once after that.
  const support = hydrated ? pushSupport() : null
  const [subscribed, setSubscribed] = useState<Subscribed | null>(null)
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (support !== 'supported') return
    let cancelled = false
    void currentSubscription().then((sub) => {
      if (cancelled) return
      if (notificationPermission() === 'denied') setSubscribed('blocked')
      else setSubscribed(sub && notificationPermission() === 'granted' ? 'on' : 'off')
    })
    return () => {
      cancelled = true
    }
  }, [support])

  const state =
    support === null || support === 'unsupported'
      ? null
      : support === 'install-first'
        ? 'install-first'
        : busy ?? subscribed

  if (state === null) return null

  if (state === 'install-first') {
    return (
      <Link href="/install" onClick={onDone} className={cn(rowClass, 'text-muted-foreground hover:bg-muted/60')}>
        <BellOff className="size-5 shrink-0" aria-hidden />
        {COPY.installFirst}
      </Link>
    )
  }

  if (state === 'blocked') {
    return (
      <p className={cn(rowClass, 'font-normal text-muted-foreground')}>
        <BellOff className="size-5 shrink-0" aria-hidden />
        {COPY.blocked}
      </p>
    )
  }

  if (state === 'on') {
    return (
      <div className={cn(rowClass, 'text-muted-foreground')}>
        <BellRing className="size-5 shrink-0 text-primary" aria-hidden />
        <span className="flex-1">{COPY.on}</span>
        <button
          type="button"
          className="text-xs underline underline-offset-2 hover:text-foreground"
          onClick={async () => {
            setBusy('working')
            try {
              await disablePush()
              setSubscribed('off')
            } catch {
              // Still subscribed: the switch stays honest.
            } finally {
              setBusy(null)
            }
          }}
        >
          {COPY.turnOff}
        </button>
      </div>
    )
  }

  return (
    <div>
      <button
        type="button"
        disabled={state === 'working'}
        className={cn(rowClass, 'text-muted-foreground hover:bg-muted/60 hover:text-foreground disabled:opacity-60')}
        onClick={async () => {
          setError(false)
          setBusy('working')
          try {
            const result = await enablePush()
            if (result === 'enabled') setSubscribed('on')
            else if (result === 'denied') setSubscribed('blocked')
            else if (result === 'unavailable') setError(true)
          } catch {
            setError(true)
          } finally {
            setBusy(null)
          }
        }}
      >
        <Bell className="size-5 shrink-0" aria-hidden />
        {state === 'working' ? COPY.working : COPY.turnOn}
      </button>
      {error && <p className="px-3 pt-1 text-xs text-destructive">{COPY.failed}</p>}
    </div>
  )
}

/** Re-binds this device to whoever is signed in, once per load. Renders nothing. */
export function PushSync() {
  useEffect(() => {
    void syncPushSubscription()
  }, [])
  return null
}
