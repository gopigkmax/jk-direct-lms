'use client'

import { useEffect, useState } from 'react'

/**
 * The landing page's "is this scaffold wired?" panel. Three subsystems that a
 * generated app needs working out of the box:
 *
 *   - Database / Authentication  — evaluated server-side once (real DB ping +
 *     Clerk-config check) and passed in as booleans.
 *   - API                        — pinged live from the browser against the
 *     public `/api/health` route, so it re-checks on every load.
 *
 * Red here is a feature, not a bug: a just-cloned app with no env yet shows the
 * exact subsystem that still needs wiring.
 *
 * Below them, the OPTIONAL features (file storage, AI, push notifications, the
 * MetaBuilder chat) — each is off until its env vars are set, so they show a
 * neutral "Not set up" rather than red. See .env.example for what each needs.
 */
type State = 'checking' | 'up' | 'down' | 'off'

function Chip({ label, state }: { label: string; state: State }) {
  const dot =
    state === 'up'
      ? 'bg-emerald-500'
      : state === 'down'
        ? 'bg-red-500'
        : state === 'off'
          ? 'bg-muted-foreground/30'
          : 'bg-muted-foreground/40 animate-pulse'
  const text =
    state === 'up'
      ? 'Connected'
      : state === 'down'
        ? 'Not connected'
        : state === 'off'
          ? 'Not set up'
          : 'Checking…'

  return (
    <div className="flex items-center gap-2.5 rounded-full border bg-background px-4 py-2 text-sm">
      <span className={`size-2 rounded-full ${dot}`} />
      <span className="font-medium">{label}</span>
      <span className="text-muted-foreground">{text}</span>
    </div>
  )
}

export interface OptionalFeatures {
  storage: boolean
  ai: boolean
  push: boolean
  chat: boolean
}

export function StatusPanel({
  database,
  authentication,
  features,
}: {
  database: boolean
  authentication: boolean
  features: OptionalFeatures
}) {
  const [api, setApi] = useState<State>('checking')

  useEffect(() => {
    let active = true
    fetch('/api/health', { cache: 'no-store' })
      .then((res) => active && setApi(res.ok ? 'up' : 'down'))
      .catch(() => active && setApi('down'))
    return () => {
      active = false
    }
  }, [])

  const optional = (on: boolean): State => (on ? 'up' : 'off')
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Chip label="Database" state={database ? 'up' : 'down'} />
        <Chip label="API" state={api} />
        <Chip label="Authentication" state={authentication ? 'up' : 'down'} />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 opacity-90 [&>div]:py-1.5 [&>div]:text-xs">
        <Chip label="File storage" state={optional(features.storage)} />
        <Chip label="AI" state={optional(features.ai)} />
        <Chip label="Notifications" state={optional(features.push)} />
        <Chip label="MetaBuilder chat" state={optional(features.chat)} />
      </div>
    </div>
  )
}
