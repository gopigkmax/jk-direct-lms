'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, ChevronDown } from 'lucide-react'
import { startViewingAs, stopViewingAs, type ViewAsResult } from '@/modules/access/application/view-as-actions'

export interface ViewAsOption {
  /** `user:<appUserId>` or `role:<roleKey>` */
  value: string
  label: string
}

/**
 * The band across the top while a super admin is viewing the app as someone
 * (src/modules/access/domain/view-as.ts). Always on screen, unlike anything in
 * the app it can't be mistaken for, and the one way back: everything that
 * would normally get you to Admin is hidden while you are someone without it.
 * The page frame reserves its height through `--view-as-h`.
 *
 * Deliberately a native <select> for switching: zero extra components, the
 * phone's own picker on mobile, and it ports to any app on the template as is.
 * (The MetaBuilder chat keeps using your real Clerk identity — it is you
 * talking to the builder, not the person you're viewing as.)
 */
export function ViewAsBar({
  who,
  detail,
  current,
  people,
  roles,
}: {
  /** "Siju" or "the Accounts role" */
  who: string
  /** e.g. their role name; shown when there is room */
  detail: string | null
  /** The current option's value, so the picker can show it */
  current: string
  people: ViewAsOption[]
  roles: ViewAsOption[]
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const go = (fn: () => Promise<ViewAsResult>) =>
    startTransition(async () => {
      setError(null)
      const res = await fn()
      if (!res.ok) setError(res.error)
      else router.refresh()
    })

  const onPick = (value: string) => {
    const [kind, ...rest] = value.split(':')
    const id = rest.join(':')
    if (!id || value === current) return
    go(() => startViewingAs(kind === 'role' ? { kind: 'role', key: id } : { kind: 'user', id }))
  }

  return (
    <div
      role="status"
      title={`What you do now is recorded as you, acting as ${who}.`}
      className="fixed inset-x-0 top-0 z-40 flex h-[var(--view-as-h)] items-center gap-2 bg-foreground px-3 text-background sm:gap-3 sm:px-4"
    >
      <Eye className="size-4 shrink-0 opacity-70" aria-hidden />
      {/* Phones: "Viewing as [picker]" — the picker carries the name. Wider: the name, then the picker to switch. */}
      <p className="shrink-0 truncate text-sm sm:min-w-0 sm:flex-1">
        <span className="opacity-70">Viewing as </span>
        <span className="hidden font-medium sm:inline">{who}</span>
        {detail && <span className="hidden opacity-70 sm:inline"> · {detail}</span>}
        {error && <span className="ml-1 text-xs opacity-90">— {error}</span>}
      </p>

      <label className="relative min-w-0 flex-1 sm:flex-none">
        <span className="sr-only">Switch to someone else</span>
        <select
          value={current}
          disabled={pending}
          onChange={(e) => onPick(e.target.value)}
          className="h-8 w-full appearance-none truncate rounded-md border border-background/25 bg-transparent pl-2.5 pr-7 text-sm text-background hover:bg-background/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/60 disabled:opacity-60 sm:w-auto sm:max-w-[14rem]"
        >
          {people.length > 0 && (
            <optgroup label="People">
              {people.map((p) => (
                <option key={p.value} value={p.value} className="text-foreground">
                  {p.label}
                </option>
              ))}
            </optgroup>
          )}
          {roles.length > 0 && (
            <optgroup label="Roles">
              {roles.map((r) => (
                <option key={r.value} value={r.value} className="text-foreground">
                  {r.label}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 opacity-70" aria-hidden />
      </label>

      <button
        type="button"
        disabled={pending}
        onClick={() => go(stopViewingAs)}
        className="h-8 shrink-0 rounded-md bg-background px-3 text-sm font-medium text-foreground hover:bg-background/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/60 disabled:opacity-60"
      >
        Back to me
      </button>
    </div>
  )
}
