'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileUp, Loader2, Trash2 } from 'lucide-react'
import { ACCEPT_QUESTIONS } from '@/modules/storage/domain/content-type'
import { lost, sendEach, sendFile } from '@/modules/storage/client/upload'
import { cn } from '@/lib/utils'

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

const ACCEPT = `${ACCEPT_QUESTIONS},audio/*,video/mp4,video/quicktime`

/** Notes and other files for a month: each goes straight to the bucket, then onto the list. */
export function MaterialUploader({ examId }: { examId: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState('')
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const base = `/api/monthly-exams/${examId}/materials`

  async function uploadOne(file: File, name: string) {
    const sent = await sendFile(`${base}/presign`, file)
    const done = await fetch(base, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...sent, title: name }) }).catch(lost)
    if (!done.ok) throw new Error(await errorOf(done, 'Upload failed'))
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (files.length === 0) return
    setError(null)
    setProgress({ done: 0, total: files.length })
    // A typed title names one file; several at once keep their own names.
    const problem = await sendEach(files, (f) => uploadOne(f, files.length === 1 ? title : ''), (done) => setProgress({ done, total: files.length }))
    setError(problem)
    if (!problem) setTitle('')
    setProgress(null)
    router.refresh()
  }

  return (
    <div className="space-y-2">
      <label className="block space-y-1">
        <span className={label}>Title (optional)</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} className={field} />
      </label>
      <input ref={input} type="file" multiple accept={ACCEPT} onChange={onPick} className="sr-only" aria-label="Notes files" />
      <button type="button" disabled={progress !== null} onClick={() => input.current?.click()} className={cn(primary, 'w-full sm:w-auto')}>
        {progress ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileUp className="size-4" aria-hidden />}
        {progress ? `${Math.min(progress.done + 1, progress.total)} of ${progress.total}…` : 'Upload files'}
      </button>
      <ErrorLine error={error} />
    </div>
  )
}

/** A bin button that asks first: removes a notes file. */
export function RemoveButton({ url, what }: { url: string; what: string }) {
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  async function remove() {
    if (!window.confirm(`Remove ${what}? This cannot be undone.`)) return
    setBusy(true)
    const res = await fetch(url, { method: 'DELETE' })
    setBusy(false)
    if (!res.ok) return window.alert(await errorOf(res, 'Could not remove it'))
    router.refresh()
  }

  return (
    <button type="button" disabled={busy} onClick={remove} className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted" aria-label={`Remove ${what}`}>
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
    </button>
  )
}
