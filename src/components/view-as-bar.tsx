'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Eye } from 'lucide-react'
import { Select } from '@/components/ui/select'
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
 * Switching uses the app's own Select dropdown.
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

      <Select
        compact
        ariaLabel="Switch to someone else"
        className="min-w-0 flex-1 sm:w-56 sm:flex-none"
        triggerClassName="h-8 border-background/30 bg-transparent text-background hover:bg-background/10 [&_svg]:text-background/70"
        value={current}
        disabled={pending}
        onChange={onPick}
        options={[...people.map((p) => ({ ...p, group: 'People' })), ...roles.map((r) => ({ ...r, group: 'Roles' }))]}
      />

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
