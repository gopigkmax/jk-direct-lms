'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileUp, Loader2, Save, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DatePicker, MonthPicker } from '@/components/ui/date-picker'

const field = 'h-11 w-full min-w-0 rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface px-3 text-sm outline-none focus-visible:border-[#14153b] focus-visible:ring-2 focus-visible:ring-[#2757b8]/30'
const label = 'block text-xs font-semibold text-muted-foreground'
const primary = 'inline-flex h-10 items-center justify-center gap-2 rounded-full bg-night px-4 text-sm font-bold text-on-night transition hover:opacity-90 disabled:opacity-60'

async function errorOf(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  return res.status === 503 ? 'Uploads are not set up yet.' : (body.error ?? fallback)
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-sm text-red-600">
      {error}
    </p>
  ) : null
}

/** A month's exam date, last day and time limit. With no `month` given, it sets up a new month. */
export function MonthlyExamForm({ month, initial }: { month: string; initial?: { opensOn: string; closesOn: string; durationMinutes: number } }) {
  const [v, setV] = useState({ month, opensOn: initial?.opensOn ?? '', closesOn: initial?.closesOn ?? '', durationMinutes: String(initial?.durationMinutes ?? 30) })
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setSaved(false)
    setV((x) => ({ ...x, [k]: e.target.value }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await fetch('/api/current-affairs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(v) })
    setBusy(false)
    if (!res.ok) return setError(await errorOf(res, 'Could not save'))
    const { id } = (await res.json()) as { id: string }
    setSaved(true)
    if (initial) router.refresh()
    else router.push(`/settings/uploads/${id}`)
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {!initial && (
          <label className="block space-y-1">
            <span className={label}>Month</span>
            <MonthPicker ariaLabel="Month" value={v.month} onChange={(m) => (setSaved(false), setV((x) => ({ ...x, month: m })))} />
          </label>
        )}
        <label className="block space-y-1">
          <span className={label}>Exam date</span>
          <DatePicker ariaLabel="Exam date" value={v.opensOn} onChange={(d) => (setSaved(false), setV((x) => ({ ...x, opensOn: d })))} />
        </label>
        <label className="block space-y-1">
          <span className={label}>Last day (optional)</span>
          <DatePicker ariaLabel="Last day" value={v.closesOn} min={v.opensOn} onChange={(d) => (setSaved(false), setV((x) => ({ ...x, closesOn: d })))} />
        </label>
        <label className="block space-y-1">
          <span className={label}>Time limit (minutes)</span>
          <input type="number" required min={1} max={300} value={v.durationMinutes} onChange={set('durationMinutes')} className={field} />
        </label>
      </div>
      <ErrorLine error={error} />
      <button type="submit" disabled={busy} className={primary}>
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />}
        {initial ? (saved ? 'Saved' : 'Save') : 'Add month'}
      </button>
    </form>
  )
}

const ACCEPT = 'application/pdf,image/*,audio/*,video/mp4,video/quicktime,.docx,.xlsx,.csv'

/** Notes and other files for a month: each goes straight to the bucket, then onto the list. */
export function MaterialUploader({ examId }: { examId: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState('')
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const base = `/api/current-affairs/${examId}/materials`

  async function uploadOne(file: File, name: string) {
    const meta = { filename: file.name, contentType: file.type }
    const presign = await fetch(`${base}/presign`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...meta, bytes: file.size }) })
    if (!presign.ok) throw new Error(await errorOf(presign, 'Upload failed'))
    const signed = (await presign.json()) as { url: string; key: string; requiredHeaders: Record<string, string> }
    const put = await fetch(signed.url, { method: 'PUT', headers: signed.requiredHeaders, body: file })
    if (!put.ok) throw new Error('The upload did not go through. Try again.')
    const done = await fetch(base, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...meta, key: signed.key, title: name }) })
    if (!done.ok) throw new Error(await errorOf(done, 'Upload failed'))
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (files.length === 0) return
    setError(null)
    setProgress({ done: 0, total: files.length })
    try {
      for (const [i, f] of files.entries()) {
        // A typed title names one file; several at once keep their own names.
        await uploadOne(f, files.length === 1 ? title : '')
        setProgress({ done: i + 1, total: files.length })
      }
      setTitle('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setProgress(null)
      router.refresh()
    }
  }

  return (
    <div className="space-y-2">
      <label className="block space-y-1">
        <span className={label}>Title (optional)</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Week 1 current affairs" maxLength={200} className={field} />
      </label>
      <input ref={input} type="file" multiple accept={ACCEPT} onChange={onPick} className="sr-only" aria-label="Notes files" />
      <button type="button" disabled={progress !== null} onClick={() => input.current?.click()} className={cn(primary, 'w-full sm:w-auto')}>
        {progress ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileUp className="size-4" aria-hidden />}
        {progress ? `${progress.done + 1} of ${progress.total}…` : 'Upload files'}
      </button>
      <ErrorLine error={error} />
    </div>
  )
}

/** A bin button that asks first: removes a notes file, or a whole month. */
export function RemoveButton({ url, what, after }: { url: string; what: string; after?: string }) {
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  async function remove() {
    if (!window.confirm(`Remove ${what}? This cannot be undone.`)) return
    setBusy(true)
    const res = await fetch(url, { method: 'DELETE' })
    setBusy(false)
    if (!res.ok) return window.alert(await errorOf(res, 'Could not remove it'))
    if (after) router.push(after)
    router.refresh()
  }

  return (
    <button type="button" disabled={busy} onClick={remove} className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted" aria-label={`Remove ${what}`}>
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
    </button>
  )
}
