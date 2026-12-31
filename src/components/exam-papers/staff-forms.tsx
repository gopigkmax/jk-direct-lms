'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Download, Eye, EyeOff, FileUp, KeyRound, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react'
import { LeftOutList } from '@/components/exam-papers/left-out'
import { plural } from '@/components/advanced-topics/shared'
import { postKept } from '@/lib/keep-alive'
import type { LeftOut } from '@/modules/exam-papers/domain/paper-reading'
import { ACCEPT_PAGES } from '@/modules/storage/domain/content-type'
import { lost, sendFile } from '@/modules/storage/client/upload'
import { cn } from '@/lib/utils'

const field = 'h-11 w-full min-w-0 rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface px-3 text-sm outline-none focus-visible:border-[#14153b] focus-visible:ring-2 focus-visible:ring-[#2757b8]/30'
const label = 'block text-xs font-semibold text-muted-foreground'
const navyBtn = 'inline-flex h-10 items-center justify-center gap-2 rounded-full bg-night px-4 text-sm font-semibold text-on-night disabled:opacity-60'
const ghostBtn = 'inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-semibold hover:bg-muted disabled:opacity-60'

async function send(method: string, url: string, body?: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok && res.status === 503 && !data.error) data.error = 'This is not set up yet.'
  return { ok: res.ok, data }
}

function Err({ e }: { e: string | null }) {
  return e ? (
    <p role="alert" className="text-sm text-red-600">
      {e}
    </p>
  ) : null
}

/** Staff: add a paper. On an exam's page the exam is fixed; on the list page staff name it. */
export function AddPaperForm({ examName }: { examName?: string }) {
  const thisYear = new Date().getFullYear()
  const empty = { examName: examName ?? '', year: String(thisYear - 1), title: '', source: 'Kerala PSC' }
  const [v, setV] = useState(empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        const r = await send('POST', '/api/exam-papers', v)
        setBusy(false)
        if (!r.ok) return setError(String(r.data.error ?? 'Could not add the paper'))
        router.push(`/settings/papers/${encodeURIComponent(String(r.data.examKey))}/${String(r.data.id)}`)
      }}
    >
      {!examName && (
        <label className="block space-y-1 sm:col-span-2">
          <span className={label}>Exam</span>
          <input required maxLength={120} value={v.examName} onChange={(e) => setV({ ...v, examName: e.target.value })} placeholder="LDC" className={field} />
        </label>
      )}
      <label className="block space-y-1">
        <span className={label}>Year</span>
        <input required type="number" inputMode="numeric" min={1980} max={thisYear} value={v.year} onChange={(e) => setV({ ...v, year: e.target.value })} className={field} />
      </label>
      <label className="block space-y-1">
        <span className={label}>Title (optional)</span>
        <input maxLength={200} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="e.g. LDC Thrissur" className={field} />
      </label>
      <label className="block space-y-1 sm:col-span-2">
        <span className={label}>Source, shown as the credit</span>
        <input maxLength={200} value={v.source} onChange={(e) => setV({ ...v, source: e.target.value })} className={field} />
      </label>
      <div className="space-y-2 sm:col-span-2">
        <Err e={error} />
        <button type="submit" disabled={busy} className={navyBtn}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />} Add paper
        </button>
      </div>
    </form>
  )
}

/** Publish / draft and delete a paper. */
export function PaperControls({ paperId, published, backHref }: { paperId: string; published: boolean; backHref: string }) {
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const run = async (method: string, body?: unknown) => {
    setBusy(true)
    setError(null)
    const r = await send(method, `/api/exam-papers/${paperId}`, body)
    setBusy(false)
    if (!r.ok) return setError(String(r.data.error ?? 'Something went wrong'))
    if (method === 'DELETE') router.push(backHref)
    else router.refresh()
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={() => run('PATCH', { published: !published })} className={cn('inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold disabled:opacity-60', published ? 'border border-border bg-surface' : 'bg-[#f2b705] text-[color:var(--pc-on-color)]')}>
          {published ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          {published ? 'Move to draft' : 'Publish to students'}
        </button>
        {confirm ? (
          <>
            <button type="button" disabled={busy} onClick={() => run('DELETE')} className="inline-flex h-10 items-center rounded-full bg-red-600 px-4 text-sm font-semibold text-white">
              Delete paper
            </button>
            <button type="button" onClick={() => setConfirm(false)} className={ghostBtn}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirm(true)} className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-surface text-muted-foreground hover:text-red-600" aria-label="Delete paper">
            <Trash2 className="size-4" aria-hidden />
          </button>
        )}
      </div>
      <Err e={error} />
    </div>
  )
}

/** Upload (or replace) the paper's PDF/photo, straight to the bucket; then let the AI read it. */
export function PaperFileTools({ paperId, hasFile, hasKey }: { paperId: string; hasFile: boolean; hasKey: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const keyInput = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [leftOut, setLeftOut] = useState<LeftOut[]>([])
  const router = useRouter()

  async function upload(file: File, kind?: 'key') {
    setError(null)
    setNote(null)
    try {
      setProgress('Uploading…')
      const sent = await sendFile(`/api/exam-papers/${paperId}/presign`, file)
      const done = await send('POST', `/api/exam-papers/${paperId}/file`, { ...sent, kind }).catch(lost)
      if (!done.ok) throw new Error(String(done.data.error ?? 'Upload failed'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setProgress(null)
      router.refresh()
    }
  }

  async function read() {
    setError(null)
    setNote(null)
    setLeftOut([])
    setProgress('Reading the paper… a full paper takes a few minutes')
    try {
      const out = await postKept<{ added: number; leftOut: LeftOut[] }>(`/api/exam-papers/${paperId}/read-questions`, undefined, 'AI reading is not set up yet.')
      // Read a second time, the questions already on the paper are not news.
      setLeftOut(out.leftOut.filter((q) => q.reason !== 'in_exam'))
      setNote(out.added ? `Added ${plural(out.added, 'question')}. Check them below.` : 'No new questions found in the file.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read the paper')
    }
    setProgress(null)
    router.refresh()
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <input ref={input} type="file" accept={ACCEPT_PAGES} className="sr-only" aria-label="Upload the paper" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f) }} />
        <button type="button" disabled={!!progress} onClick={() => input.current?.click()} className={hasFile ? ghostBtn : navyBtn}>
          <FileUp className="size-4" aria-hidden /> {hasFile ? 'Replace file' : 'Upload PDF or photo'}
        </button>
        <input ref={keyInput} type="file" accept="application/pdf" className="sr-only" aria-label="Upload the answer key" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f, 'key') }} />
        <button type="button" disabled={!!progress} onClick={() => keyInput.current?.click()} className={ghostBtn}>
          <KeyRound className="size-4" aria-hidden /> {hasKey ? 'Replace answer key' : 'Upload final answer key'}
        </button>
        {hasFile && (
          <button type="button" disabled={!!progress} onClick={read} className={navyBtn}>
            <Sparkles className="size-4 text-[#f2b705]" aria-hidden /> Read questions with AI
          </button>
        )}
      </div>
      {progress && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> {progress}
        </p>
      )}
      {note && <p className="text-sm font-medium text-emerald-700">{note}</p>}
      <LeftOutList leftOut={leftOut} />
      <Err e={error} />
    </div>
  )
}

/** The paper's time limit in minutes; empty = untimed. */
export function TimeLimitForm({ paperId, minutes }: { paperId: string; minutes: number | null }) {
  const [v, setV] = useState(minutes === null ? '' : String(minutes))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const saved = minutes === null ? '' : String(minutes)
  return (
    <form
      className="space-y-1.5"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        const r = await send('PATCH', `/api/exam-papers/${paperId}`, { durationMinutes: v === '' ? null : Number(v) })
        setBusy(false)
        if (!r.ok) return setError(String(r.data.error ?? 'Could not save'))
        router.refresh()
      }}
    >
      <label className="block space-y-1">
        <span className={label}>Time limit in minutes (empty = no limit)</span>
        <span className="flex gap-2">
          <input type="number" inputMode="numeric" min={1} max={300} value={v} onChange={(e) => setV(e.target.value)} className={field} />
          <button type="submit" disabled={busy || v === saved} className={ghostBtn}>
            Save
          </button>
        </span>
      </label>
      <Err e={error} />
    </form>
  )
}

/** Staff: fetch the next new paper from Kerala PSC as a draft. */
export function PscImportButton() {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  async function run() {
    setBusy(true)
    setNote(null)
    setError(null)
    try {
      const { imported, failed } = await postKept<{ imported: { title: string; questions: number }[]; failed: { title: string; reason: string }[] }>('/api/exam-papers/import', undefined, 'AI reading is not set up yet.')
      setNote(imported.length ? imported.map((p) => `Added draft “${p.title}” with ${p.questions} questions.`).join(' ') : failed.length ? null : 'No new papers at Kerala PSC.')
      if (failed.length) setError(failed.map((p) => `${p.title}: ${p.reason}`).join(' · '))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach Kerala PSC')
    }
    setBusy(false)
    router.refresh()
  }
  return (
    <div className="space-y-2">
      <button type="button" disabled={busy} onClick={run} className={navyBtn}>
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
        {busy ? 'Fetching and reading… a few minutes' : 'Get the next paper from Kerala PSC'}
      </button>
      {note && <p className="text-sm font-medium text-emerald-700">{note}</p>}
      <Err e={error} />
    </div>
  )
}
