'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bell, BellOff, Smartphone, X } from 'lucide-react'
import {
  currentSubscription,
  enablePush,
  notificationPermission,
  promptKind,
  pushSupport,
  type PromptKind,
} from '@/modules/push/client/push-client'
import { BottomBanner } from './bottom-banner'

/** A phone keeps the app in memory: back after this long away counts as opening it again. */
const REOPENED_AFTER_MS = 30 * 60 * 1000

const actionClass =
  'mt-2.5 flex h-9 w-full items-center justify-center rounded-xl bg-[#1e3a8a] px-4 text-[13px] font-bold text-white transition hover:opacity-90 active:opacity-80 disabled:opacity-70'

/**
 * The small "turn on notifications" card for STUDENTS. Unlike the staff nudge it has no snooze: closing it
 * lasts for this visit only, and it is back each time the app is opened until notifications are on for this
 * device. It never covers an exam that is being taken.
 */
export function StudentPushPrompt({ name }: { name: string | null }) {
  const pathname = usePathname()
  const [kind, setKind] = useState<PromptKind | null>(null)
  const [closed, setClosed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const hiddenAt = useRef<number | null>(null)

  const check = useCallback(async () => {
    const subscribed = Boolean(await currentSubscription())
    setKind(promptKind({ support: pushSupport(), permission: notificationPermission(), subscribed }))
  }, [])

  // Each page: they may have just switched it on in App & notifications.
  useEffect(() => {
    // The state is set after an await, once the browser has answered.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void check()
  }, [check, pathname])

  // Coming back: from the phone's settings (now allowed?), or after a while away (a new visit).
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now()
        return
      }
      if (hiddenAt.current !== null && Date.now() - hiddenAt.current > REOPENED_AFTER_MS) setClosed(false)
      void check()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [check])

  if (!kind || closed || pathname === '/install' || /\/exam(\/|$)|^\/advanced-topics\/./.test(pathname)) return null

  const line = (text: string) => (name ? `${name}, ${text}` : text[0].toUpperCase() + text.slice(1))
  const Icon = kind === 'ask' ? Bell : kind === 'blocked' ? BellOff : Smartphone
  const text =
    kind === 'ask'
      ? line('don’t miss your topics and exams!')
      : kind === 'blocked'
        ? line(`notifications are blocked. Allow them in your ${window.navigator.maxTouchPoints > 0 ? 'phone' : 'browser'} settings.`)
        : line('add the app to your home screen to get notifications')

  const turnOn = async () => {
    setBusy(true)
    setFailed(false)
    try {
      const result = await enablePush()
      if (result === 'enabled') setKind(null)
      else if (result === 'denied') setKind('blocked')
      else if (result === 'dismissed') setClosed(true)
      else setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <BottomBanner cardClassName="max-w-sm p-3">
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f2b705] text-[#0a1a3f]">
          <Icon className="size-4" aria-hidden />
        </span>
        <p className="min-w-0 flex-1 text-[13px] font-bold leading-snug text-pretty text-[var(--pc-em)]">{text}</p>
        <button
          type="button"
          aria-label="Close"
          onClick={() => setClosed(true)}
          className="-mr-1.5 flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
      {kind === 'ask' && (
        <button type="button" disabled={busy} onClick={() => void turnOn()} className={actionClass}>
          {busy ? 'One moment…' : 'Turn on notifications'}
        </button>
      )}
      {kind === 'install' && (
        <Link href="/install" className={actionClass}>
          Show me how
        </Link>
      )}
      {failed && kind === 'ask' && <p className="mt-1.5 text-center text-xs text-destructive">That didn’t work. Please try again.</p>}
    </BottomBanner>
  )
}
