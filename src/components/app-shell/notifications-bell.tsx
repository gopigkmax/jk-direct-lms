'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BookOpenText, CalendarX, CaretRight, CheckCircle, Exam, Fire, Notepad, UsersThree, X } from '@phosphor-icons/react/dist/ssr'
import { Sym } from '@/components/porcelain/ui'
import { cn } from '@/lib/utils'
import type { Reminder } from '@/modules/mentorship/application/reminders'

const TONE = { blue: 'bg-[#DDE2F6] text-[#3c4a9e]', rose: 'bg-[#FDECEE] text-[#b3263a]', gold: 'bg-[#FFF2D4] text-[#7a5a00]' } as const
const KIND_ICON = { notes: Notepad, students: UsersThree, exam: Exam, revise: BookOpenText, missed: CalendarX, streak: Fire } as const

// ── One shared feed for every bell on the page (the desktop one and the phone one are both mounted) ──
const SEEN_KEY = 'jk:seen-reminders'
let items: Reminder[] = []
let seen = new Set<string>()
let loadedFor: string | null = null
let loadedAt = 0
let loadedAs: string | null = null
/** A director's reminders read every programme's students: refresh at most this often while moving between pages. */
const REFRESH_MS = 30_000
const listeners = new Set<() => void>()
let snapshot = { items, seen }
const emit = () => {
  snapshot = { items, seen }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
const EMPTY = { items: [] as Reminder[], seen: new Set<string>() }

/**
 * Fetch on a new page (pathname), at most every REFRESH_MS: after a change elsewhere (notes uploaded,
 * a day finished) the counts follow on the next page without a query on every click.
 */
function load(pathname: string, who: string) {
  if (loadedAs !== who) {
    // Someone else now (a super admin viewing as a student, or back): their reminders, not the last person's.
    if (loadedAs !== null) {
      items = []
      emit()
    }
    loadedAs = who
    loadedFor = null
  }
  if (loadedFor === pathname || (loadedFor !== null && Date.now() - loadedAt < REFRESH_MS)) return
  loadedFor = pathname
  loadedAt = Date.now()
  if (seen.size === 0) {
    try {
      seen = new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[])
    } catch {
      seen = new Set()
    }
  }
  fetch('/api/notifications', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : { items: [] }))
    .then((d: { items?: Reminder[] }) => {
      if (loadedAs !== who) return
      items = d.items ?? []
      emit()
    })
    .catch(() => {})
}

/** Opening the list marks what is in it as seen; only those ids are kept, so the store never grows. */
function markSeen() {
  seen = new Set(items.map((i) => i.id))
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen]))
  } catch {}
  emit()
}


const KICKER = { notes: 'Notes', students: 'Students', exam: 'Exam', revise: 'Revision', missed: 'Catch up', streak: 'Streak' } as const
const KICKER_TONE = { blue: 'text-[#3c4a9e]', rose: 'text-[#b3263a]', gold: 'text-[#8a6500]' } as const

/**
 * The notifications bell: a glass button in the top bar (app-nav.tsx). The list drops down under the
 * bar, full width on phones and tablets, a card at the right from lg. The badge counts reminders not seen yet, and those
 * carry a dot in the list; each one opens its screen.
 */
export function NotificationsBell({ who }: { /** Whose reminders these are: another person or role loads its own. */ who: string }) {
  const pathname = usePathname()
  const feed = useSyncExternalStore(subscribe, () => snapshot, () => EMPTY)
  const [open, setOpen] = useState(false)
  /** What was new when the list was opened (opening marks everything seen; the dots stay until it closes). */
  const [fresh, setFresh] = useState<Set<string>>(() => new Set())

  // Close on route change (adjust state during render, no effect).
  const [at, setAt] = useState(pathname)
  if (at !== pathname) {
    setAt(pathname)
    setOpen(false)
  }

  useEffect(() => load(pathname, who), [pathname, who])

  const close = useCallback(() => setOpen(false), [])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close])

  const unseen = feed.items.filter((i) => !feed.seen.has(i.id))
  const toggle = () => {
    if (!open) {
      setFresh(new Set(unseen.map((i) => i.id)))
      markSeen()
    }
    setOpen(!open)
  }
  const count = feed.items.length

  return (
    <div className="shrink-0">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={unseen.length ? `Notifications, ${unseen.length} new` : 'Notifications'}
        className="glass-btn"
      >
        <Sym name="notifications" className="text-[var(--pc-tan)]" />
        {unseen.length > 0 && !open && (
          <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-semibold" style={{ background: '#f2b705', color: '#14153b' }}>
            {unseen.length > 9 ? '9+' : unseen.length}
          </span>
        )}
      </button>

      <div className={cn('fixed inset-0 z-40', open ? 'visible' : 'pointer-events-none invisible')} aria-hidden={!open}>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close"
          onClick={close}
          className={cn('absolute inset-0 bg-[#0b0c24]/45 backdrop-blur-[2px] transition-opacity duration-200', open ? 'opacity-100' : 'opacity-0')}
          // The dim starts under the top bar, so the bar (and this bell, to close) stays sharp.
          style={{ top: 'calc(var(--view-as-h, 0px) + var(--bar-h))' }}
        />
        <div
          role="dialog"
          aria-label="Notifications"
          className={cn(
            'absolute inset-x-0 flex flex-col overflow-hidden rounded-b-3xl bg-surface shadow-[0_24px_40px_-20px_rgba(20,21,59,0.5)] transition-[transform,opacity] duration-200 ease-out',
            'lg:inset-x-auto lg:right-4 lg:mt-2 lg:w-[24rem] lg:rounded-3xl lg:ring-1 lg:ring-[#E6E8F0]',
            open ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0',
          )}
          style={{ top: 'calc(var(--view-as-h, 0px) + var(--bar-h))', maxHeight: 'calc(100dvh - var(--view-as-h, 0px) - var(--bar-h) - 6rem)' }}
        >
          <div className="flex items-center gap-2 border-b border-[#EEF0F5] py-3 pr-3 pl-5">
            <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-[#14153b]">Notifications</h2>
            {count > 0 && <span className="st-num rounded-full bg-[#EEF0F8] px-2 py-0.5 text-[11px] font-bold text-[#3c4a9e]">{count}</span>}
            <button
              type="button"
              tabIndex={open ? 0 : -1}
              onClick={close}
              aria-label="Close notifications"
              className="ml-auto flex size-9 items-center justify-center rounded-full text-[#8a8a9c] transition hover:bg-[#F4F5FA] hover:text-[#14153b]"
            >
              <X className="size-[18px]" weight="bold" />
            </button>
          </div>

          {count === 0 ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-[#EEF0F8] text-[#5B6BC0]">
                <CheckCircle className="size-6" weight="duotone" />
              </span>
              <p className="mt-3 text-[15px] font-semibold text-[#14153b]">You&rsquo;re all caught up</p>
              <p className="mt-1 text-[13px] text-[#8a8a9c]">Reminders show here when something needs doing.</p>
            </div>
          ) : (
            <ul className="divide-y divide-[#F0F1F6] overflow-y-auto">
              {feed.items.map((r) => {
                const Icon = KIND_ICON[r.kind]
                const isNew = fresh.has(r.id)
                return (
                  <li key={r.id}>
                    <Link
                      href={r.href}
                      tabIndex={open ? 0 : -1}
                      onClick={close}
                      className={cn('group flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-[#F7F8FC] active:bg-[#EEF0F8]', isNew && 'bg-[#FFFBEF]')}
                    >
                      <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-full', TONE[r.tone])}>
                        <Icon className="size-[22px]" weight="duotone" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn('flex items-center gap-1.5 text-[11px] font-semibold', KICKER_TONE[r.tone])}>
                          {KICKER[r.kind]}
                          {isNew && <span className="size-1.5 rounded-full bg-[#f2b705]" aria-label="new" />}
                        </span>
                        <span className="mt-0.5 block text-[14.5px] leading-snug font-bold text-[#14153b]">{r.title}</span>
                        <span className="mt-0.5 block text-[12.5px] leading-snug text-[#6b6d82]">{r.sub}</span>
                      </span>
                      <CaretRight className="size-4 shrink-0 text-[#c3c5d3] transition-transform group-hover:translate-x-0.5 group-hover:text-[#5B6BC0]" weight="bold" aria-hidden />
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
