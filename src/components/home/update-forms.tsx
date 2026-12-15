'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarPlus, Loader2, Send, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CATEGORIES, type NewsKind } from '@/modules/updates/domain/updates'
import { Select } from '@/components/ui/select'
import { DatePicker } from '@/components/ui/date-picker'

const field = 'h-11 w-full min-w-0 rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface px-3 text-sm outline-none focus-visible:border-[#14153b] focus-visible:ring-2 focus-visible:ring-[#2757b8]/30'
const label = 'block text-xs font-semibold text-muted-foreground'

async function send(method: string, url: string, body?: unknown): Promise<string | null> {
  const res = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
  if (res.ok) return null
  const b = (await res.json().catch(() => ({}))) as { error?: string }
  return b.error ?? 'Something went wrong'
}

/** Post a PSC news item (Malayalam welcome) or a current-affairs story. */
export function NewsForm() {
  const [kind, setKind] = useState<NewsKind>('psc')
  const [v, setV] = useState({ category: CATEGORIES.psc[0], title: '', summary: '', link: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        const err = await send('POST', '/api/updates/news', { kind, ...v })
        setBusy(false)
        if (err) return setError(err)
        setV({ ...v, title: '', summary: '', link: '' })
        router.refresh()
      }}
    >
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="tablist">
        {(['psc', 'affairs'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => {
              setKind(k)
              setV({ ...v, category: CATEGORIES[k][0] })
            }}
            className={cn('h-9 rounded-lg text-sm font-semibold transition', kind === k ? 'bg-surface shadow-sm' : 'text-muted-foreground')}
          >
            {k === 'psc' ? 'PSC news' : 'Current affairs'}
          </button>
        ))}
      </div>
      <label className="block space-y-1">
        <span className={label}>Category</span>
        <Select ariaLabel="Category" value={v.category} onChange={(c) => setV({ ...v, category: c })} options={CATEGORIES[kind].map((c) => ({ value: c, label: c }))} />
      </label>
      <label className="block space-y-1">
        <span className={label}>Headline</span>
        <input required maxLength={200} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} className={cn(field, kind === 'psc' && 'ml')} placeholder={kind === 'psc' ? 'എൽ.ഡി.സി 2026 വിജ്ഞാപനം പ്രസിദ്ധീകരിച്ചു' : 'ISRO schedules its next PSLV launch'} />
      </label>
      <label className="block space-y-1">
        <span className={label}>Detail (optional, shown on wide screens)</span>
        <textarea maxLength={600} rows={2} value={v.summary} onChange={(e) => setV({ ...v, summary: e.target.value })} className={cn(field, 'h-auto py-2', kind === 'psc' && 'ml')} />
      </label>
      <label className="block space-y-1">
        <span className={label}>Source link (optional)</span>
        <input type="url" value={v.link} onChange={(e) => setV({ ...v, link: e.target.value })} className={field} placeholder="https://keralapsc.gov.in/…" />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-full bg-night px-5 text-sm font-semibold text-on-night disabled:opacity-60">
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />} Post to home
      </button>
    </form>
  )
}

export function ExamDateForm({ today }: { today: string }) {
  const [v, setV] = useState({ title: '', place: '', examOn: '', note: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        const err = await send('POST', '/api/updates/exams', v)
        setBusy(false)
        if (err) return setError(err)
        setV({ title: '', place: '', examOn: '', note: '' })
        router.refresh()
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className={label}>Exam</span>
          <input required maxLength={120} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} className={field} placeholder="LDC" />
        </label>
        <label className="block space-y-1">
          <span className={label}>District or place (optional)</span>
          <input maxLength={80} value={v.place} onChange={(e) => setV({ ...v, place: e.target.value })} className={field} placeholder="Thrissur" />
        </label>
        <label className="block space-y-1">
          <span className={label}>Date</span>
          <DatePicker ariaLabel="Date" min={today} value={v.examOn} onChange={(d) => setV({ ...v, examOn: d })} />
        </label>
        <label className="block space-y-1">
          <span className={label}>Note (optional)</span>
          <input maxLength={200} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} className={field} placeholder="1:30 PM · OMR" />
        </label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-full bg-night px-5 text-sm font-semibold text-on-night disabled:opacity-60">
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <CalendarPlus className="size-4" aria-hidden />} Add to calendar
      </button>
    </form>
  )
}

export function RemoveButton({ url, what }: { url: string; what: string }) {
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        await send('DELETE', url)
        setBusy(false)
        router.refresh()
      }}
      aria-label={`Remove ${what}`}
      className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-red-600"
    >
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
    </button>
  )
}
