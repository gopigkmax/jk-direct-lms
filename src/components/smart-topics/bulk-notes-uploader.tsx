'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, FileText, Loader2, Sparkles, Upload, X } from 'lucide-react'
import { cn } from '@/lib/utils'

type Status = 'ready' | 'uploading' | 'reading' | 'done' | 'error'

interface Row {
  id: number
  file: File
  day: number
  status: Status
  note: string
}

const PROGRAMME_DAYS = 90
const NOT_SET_UP = 'not-set-up'

/**
 * Drop in the handwritten notes (PDFs or photos), one file per day. Each one is uploaded, then
 * the AI reads it and drafts the day's topic, key facts and 5-question quick check. The director
 * only picks files; days are numbered in order starting at the first empty day (editable).
 */
export function BulkNotesUploader({ programmeId, firstEmptyDay }: { programmeId: string; firstEmptyDay: number }) {
  const input = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [running, setRunning] = useState(false)
  const [open, setOpen] = useState(false)
  const [summary, setSummary] = useState<string | null>(null)
  const router = useRouter()

  function patch(id: number, p: Partial<Row>) {
    setRows((all) => all.map((r) => (r.id === id ? { ...r, ...p } : r)))
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    e.target.value = ''
    setRows((all) => {
      let day = all.length ? Math.max(...all.map((r) => r.day)) + 1 : firstEmptyDay
      return [...all, ...picked.map((file, i) => ({ id: Date.now() + i, file, day: Math.min(day++, PROGRAMME_DAYS), status: 'ready' as Status, note: '' }))]
    })
  }

  async function api(url: string, body: unknown): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
    if (res.ok) return { ok: true, data }
    return { ok: false, error: res.status === 503 ? NOT_SET_UP : String(data.error ?? 'Something went wrong') }
  }

  async function processRow(r: Row) {
    try {
      patch(r.id, { status: 'uploading', note: '' })
      const meta = { as: 'teacher', programmeId, dayNumber: r.day, filename: r.file.name, contentType: r.file.type }
      const presign = await api('/api/smart-topics/files/presign', { ...meta, bytes: r.file.size })
      if (!presign.ok) throw new Error(presign.error === NOT_SET_UP ? 'File storage is not set up yet (the S3 settings are missing in .env).' : presign.error)
      const { url, key, requiredHeaders } = presign.data as { url: string; key: string; requiredHeaders: Record<string, string> }
      const put = await fetch(url, { method: 'PUT', headers: requiredHeaders, body: r.file })
      if (!put.ok) throw new Error('The upload did not go through.')
      const done = await api('/api/smart-topics/files', { ...meta, key })
      if (!done.ok) throw new Error(done.error === NOT_SET_UP ? 'File storage is not set up yet (the S3 settings are missing in .env).' : done.error)

      patch(r.id, { status: 'reading' })
      const gen = await api(`/api/smart-topics/programmes/${programmeId}/days/${r.day}/generate`, {})
      if (!gen.ok) {
        // The notes are saved; only the AI step failed. Say so, and keep going.
        patch(r.id, { status: 'error', note: `Uploaded, but not read: ${gen.error === NOT_SET_UP ? 'AI is not set up yet (no Azure OpenAI or OpenAI key is configured).' : gen.error}` })
        return
      }
      const g = gen.data as { title: string; keyFacts: number; questions: number; source?: string }
      patch(r.id, {
        status: 'done',
        note: `${g.title} · ${g.keyFacts} key facts · ${g.questions} questions${g.source === 'offline' ? ' (basic offline reading: add an OpenAI key for full handwriting reading)' : ''}`,
      })
    } catch (err) {
      patch(r.id, { status: 'error', note: err instanceof Error ? err.message : 'Failed' })
    }
  }

  async function run() {
    setRunning(true)
    setSummary(null)
    const queue = rows.filter((x) => x.status === 'ready' || x.status === 'error')
    // One at a time: reading a long PDF is slow, and this keeps the list easy to follow.
    for (const r of queue) await processRow(r)
    setRunning(false)
    // Finished files leave the list so it never piles up; only the ones that need attention stay.
    let failed = 0
    setRows((all) => {
      failed = all.filter((r) => r.status === 'error').length
      return all.filter((r) => r.status === 'error')
    })
    const ok = queue.length - failed
    setSummary(`${ok} ${ok === 1 ? 'day' : 'days'} updated${failed ? `, ${failed} need attention` : ''}.`)
    if (failed === 0) setOpen(false)
    router.refresh()
  }

  const pending = rows.filter((r) => r.status === 'ready' || r.status === 'error').length

  if (!open) {
    return (
      <div className="sticker-flat flex flex-wrap items-center gap-3 p-4">
        <button type="button" onClick={() => setOpen(true)} className="pill-btn pill-btn-yellow">
          <Upload className="size-4" aria-hidden /> Upload handwritten notes
        </button>
        {summary && (
          <p role="status" className="flex items-center gap-2 text-sm font-medium text-[#2757b8]">
            <Check className="size-4" aria-hidden /> {summary}
            <button type="button" onClick={() => setSummary(null)} className="text-xs font-normal text-muted-foreground underline">
              Dismiss
            </button>
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="sticker tape p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <Sparkles className="size-5 text-[#2757b8]" aria-hidden /> Upload handwritten <span className="serif-i">notes</span>
        </h2>
        <button type="button" onClick={() => setOpen(false)} disabled={running} className="text-sm font-semibold text-muted-foreground hover:text-foreground disabled:opacity-40">
          Close
        </button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Pick the notes, one PDF or photo per day. The AI reads each one and fills in the topic, the key facts and the 5-question quick check. You don&apos;t type anything.
      </p>
      {summary && <p role="status" className="mt-2 text-sm font-medium text-[#2757b8]">{summary}</p>}

      <input ref={input} type="file" multiple accept="image/*,application/pdf" onChange={onPick} className="sr-only" aria-label="Choose handwritten notes" />
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" disabled={running} onClick={() => input.current?.click()} className="pill-btn disabled:opacity-60">
          <Upload className="size-4" aria-hidden /> {rows.length ? 'Add more files' : 'Choose notes'}
        </button>
        {pending > 0 && (
          <button type="button" disabled={running} onClick={run} className="pill-btn pill-btn-yellow disabled:opacity-60">
            {running ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
            {running ? 'Working…' : `Upload and read ${pending} ${pending === 1 ? 'file' : 'files'}`}
          </button>
        )}
      </div>

      {rows.length > 0 && (
        <ul className="mt-4 space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 rounded-xl border-[1.5px] border-border bg-white p-3 text-sm">
              <FileText className="size-5 shrink-0 text-[#2757b8]" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.file.name}</p>
                {r.note && <p className={cn('text-xs', r.status === 'error' ? 'text-red-600' : 'text-muted-foreground')}>{r.note}</p>}
                {(r.status === 'uploading' || r.status === 'reading') && (
                  <p className="text-xs text-muted-foreground">{r.status === 'uploading' ? 'Uploading…' : 'The AI is reading the notes… (about a minute)'}</p>
                )}
              </div>
              <label className="flex shrink-0 items-center gap-1.5 text-xs font-semibold">
                Day
                <input
                  type="number"
                  min={1}
                  max={PROGRAMME_DAYS}
                  value={r.day}
                  disabled={r.status !== 'ready' && r.status !== 'error'}
                  onChange={(e) => patch(r.id, { day: Math.min(PROGRAMME_DAYS, Math.max(1, Number(e.target.value) || 1)) })}
                  className="h-9 w-16 rounded-lg border-[1.5px] border-[#14153b]/30 bg-white px-2 text-center text-sm"
                />
              </label>
              <span className="flex size-6 shrink-0 items-center justify-center" aria-label={r.status}>
                {r.status === 'done' ? <Check className="size-5 text-emerald-600" /> : r.status === 'error' ? <X className="size-5 text-red-600" /> : r.status === 'ready' ? null : <Loader2 className="size-4 animate-spin" />}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
