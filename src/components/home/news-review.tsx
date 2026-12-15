'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, Check, Loader2, RefreshCw, X } from 'lucide-react'
import { LocalTime } from '@/components/local-time'
import { cn } from '@/lib/utils'
import { CATEGORIES, type NewsKind } from '@/modules/updates/domain/updates'
import { Select } from '@/components/ui/select'

export interface ReviewDraft {
  id: string
  kind: NewsKind
  category: string
  title: string
  summary: string | null
  link: string | null
  source: string | null
  /** When it was gathered, ISO. */
  at: string
}

export interface ReviewSource {
  id: string
  name: string
  checkedAt: string | null
  error: string | null
}

const field = 'h-11 w-full min-w-0 rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface px-3 text-sm outline-none focus-visible:border-[#14153b] focus-visible:ring-2 focus-visible:ring-[#2757b8]/30'

async function send(method: string, url: string, body?: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
  return { ok: res.ok, data: (await res.json().catch(() => ({}))) as Record<string, unknown> }
}

/** The feeds' last check ("Check now" publishes new stories straight to Home), plus any older drafts still waiting from before auto-publishing. */
export function NewsReview({ drafts, sources }: { drafts: ReviewDraft[]; sources: ReviewSource[] }) {
  const router = useRouter()
  const [checking, setChecking] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [tab, setTab] = useState<'all' | NewsKind>('all')
  const started = useRef(false)

  async function check(manual: boolean) {
    setChecking(true)
    setNote(null)
    const { ok, data } = await send('POST', '/api/updates/gather', { manual })
    setChecking(false)
    if (!ok) return setNote(typeof data.error === 'string' ? data.error : 'Could not check the feeds')
    const found = Number(data.found ?? 0)
    if (manual) setNote(found ? `${found} new ${found === 1 ? 'story' : 'stories'}` : 'Nothing new')
    if (found || manual) router.refresh()
  }

  // Opening the page checks any feed that is due, so drafts are fresh even without the timer.
  useEffect(() => {
    if (started.current) return
    started.current = true
    void check(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const counts = { all: drafts.length, psc: drafts.filter((d) => d.kind === 'psc').length, affairs: drafts.filter((d) => d.kind === 'affairs').length }
  const shown = tab === 'all' ? drafts : drafts.filter((d) => d.kind === tab)
  const failing = sources.filter((s) => s.error)
  const last = sources.map((s) => s.checkedAt).filter((t): t is string => !!t).sort().at(-1)

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="grid flex-1 grid-cols-3 gap-1 rounded-xl bg-muted p-1" role="tablist">
          {([
            ['all', 'All'],
            ['psc', 'PSC'],
            ['affairs', 'Affairs'],
          ] as const).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('h-9 rounded-lg text-sm font-semibold transition', tab === k ? 'bg-surface shadow-sm' : 'text-muted-foreground')}>
              {label} <span className="text-xs text-muted-foreground">{counts[k]}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => check(true)}
          disabled={checking}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-[#14153b]/15 bg-surface px-4 text-sm font-semibold disabled:opacity-60"
        >
          <RefreshCw className={cn('size-4', checking && 'animate-spin')} aria-hidden /> {checking ? 'Checking…' : 'Check now'}
        </button>
      </div>

      <p className="text-xs text-muted-foreground" aria-live="polite">
        {note ? <span className="font-semibold text-[#14153b]">{note} · </span> : null}
        {last ? (
          <>
            Last checked <LocalTime value={last} mode="time" />
          </>
        ) : (
          'Not checked yet'
        )}
        {failing.length > 0 && (
          <span className="text-red-600">
            {' · '}
            {[...new Set(failing.map((s) => s.error!))]
              .map((error) => {
                const list = failing.filter((s) => s.error === error)
                return `${list.length > 1 ? `${list.length} feeds` : list[0].name}: ${error}`
              })
              .join(' · ')}
          </span>
        )}
      </p>

      {shown.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-[#faf7ee] px-4 py-8 text-center text-sm text-muted-foreground">{checking ? 'Looking for new stories…' : 'All caught up.'}</div>
      ) : (
        <ul className="space-y-3">
          {shown.map((d) => (
            <DraftCard key={d.id} d={d} />
          ))}
        </ul>
      )}
    </div>
  )
}

function DraftCard({ d }: { d: ReviewDraft }) {
  const router = useRouter()
  const [v, setV] = useState({ category: d.category, title: d.title, summary: d.summary ?? '' })
  const [busy, setBusy] = useState<'approve' | 'discard' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [gone, setGone] = useState(false)
  const ml = d.kind === 'psc'

  async function act(what: 'approve' | 'discard') {
    setBusy(what)
    setError(null)
    const { ok, data } = what === 'approve' ? await send('POST', `/api/updates/drafts/${d.id}`, { ...v, link: d.link ?? '' }) : await send('DELETE', `/api/updates/drafts/${d.id}`)
    setBusy(null)
    if (!ok) return setError(typeof data.error === 'string' ? data.error : 'Something went wrong')
    setGone(true)
    router.refresh()
  }

  if (gone) return null
  return (
    <li className={cn('overflow-hidden rounded-xl border bg-surface', ml ? 'border-[#f2b705]/50' : 'border-[#2757b8]/25')}>
      <div className={cn('flex items-center gap-2 px-3 py-2 text-[11px] font-bold tracking-wide uppercase', ml ? 'bg-[#fff6d6] text-[#7a5a00]' : 'bg-[#eaf0fb] text-[#2757b8]')}>
        <span>{ml ? 'PSC news' : 'Current affairs'}</span>
        {d.source && <span className="truncate font-semibold tracking-normal normal-case opacity-80">· {d.source}</span>}
        <span className="ml-auto shrink-0 font-semibold tracking-normal normal-case opacity-70">
          <LocalTime value={d.at} mode="time" />
        </span>
      </div>
      <div className="space-y-2.5 p-3">
        <textarea
          aria-label="Headline"
          rows={2}
          maxLength={200}
          value={v.title}
          onChange={(e) => setV({ ...v, title: e.target.value })}
          className={cn(field, 'h-auto resize-none py-2 font-semibold', ml && 'ml')}
        />
        <textarea
          aria-label="Detail"
          rows={2}
          maxLength={600}
          value={v.summary}
          placeholder="Detail (optional)"
          onChange={(e) => setV({ ...v, summary: e.target.value })}
          className={cn(field, 'h-auto py-2', ml && 'ml')}
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select ariaLabel="Category" value={v.category} onChange={(c) => setV({ ...v, category: c })} options={CATEGORIES[d.kind].map((c) => ({ value: c, label: c }))} className="sm:w-44" />
          {d.link && (
            <a href={d.link} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1 text-sm font-semibold text-[#2757b8] hover:underline">
              Source <ArrowUpRight className="size-4" aria-hidden />
            </a>
          )}
          <span className="flex gap-2 sm:ml-auto">
            <button type="button" disabled={!!busy} onClick={() => act('discard')} className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-border px-4 text-sm font-semibold text-muted-foreground hover:text-red-600 disabled:opacity-60 sm:flex-none">
              {busy === 'discard' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <X className="size-4" aria-hidden />} Discard
            </button>
            <button type="button" disabled={!!busy || !v.title.trim()} onClick={() => act('approve')} className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-night px-5 text-sm font-semibold text-on-night disabled:opacity-60 sm:flex-none">
              {busy === 'approve' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />} Approve
            </button>
          </span>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </div>
    </li>
  )
}
