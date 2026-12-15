'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff, Loader2, PenLine, Plus, Trash2, Upload } from 'lucide-react'
import { cn } from '@/lib/utils'

const field = 'h-11 w-full min-w-0 rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface px-3 text-sm outline-none focus-visible:border-[#14153b] focus-visible:ring-2 focus-visible:ring-[#2757b8]/30'

async function send(method: string, url: string, body?: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok && res.status === 503) data.error = 'File uploads are not set up yet.'
  return { ok: res.ok, data }
}

function Err({ e }: { e: string | null }) {
  return e ? (
    <p role="alert" className="text-sm text-red-600">
      {e}
    </p>
  ) : null
}

/** Staff: upload PDFs or photos as notes (one note per file, named after the file), or write notes. */
export function AddNotes({ subjectKey }: { subjectKey: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [writing, setWriting] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [v, setV] = useState({ title: '', body: '' })
  const router = useRouter()

  async function upload(files: File[]) {
    setError(null)
    try {
      for (const [i, file] of files.entries()) {
        setProgress(`Uploading ${i + 1} of ${files.length}…`)
        const meta = { filename: file.name, contentType: file.type }
        const pre = await send('POST', `/api/subjects/${subjectKey}/notes/presign`, { ...meta, bytes: file.size })
        if (!pre.ok) throw new Error(String(pre.data.error ?? 'Upload failed'))
        const signed = pre.data as { url: string; key: string; requiredHeaders: Record<string, string> }
        const put = await fetch(signed.url, { method: 'PUT', headers: signed.requiredHeaders, body: file })
        if (!put.ok) throw new Error('The upload did not go through. Try again.')
        const done = await send('POST', `/api/subjects/${subjectKey}/notes/files`, { ...meta, key: signed.key })
        if (!done.ok) throw new Error(String(done.data.error ?? 'Upload failed'))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setProgress(null)
      router.refresh()
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input ref={input} type="file" multiple accept="application/pdf,image/*" className="sr-only" aria-label="Upload notes" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void upload(f) }} />
        <button type="button" disabled={!!progress} onClick={() => input.current?.click()} className="inline-flex h-10 items-center gap-2 rounded-full bg-night px-4 text-sm font-semibold text-on-night disabled:opacity-60">
          {progress ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />}
          {progress ?? 'Upload PDF or photos'}
        </button>
        <button type="button" onClick={() => setWriting((w) => !w)} className={cn('inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold hover:bg-muted', writing && 'bg-muted')}>
          <PenLine className="size-4" aria-hidden /> Write notes
        </button>
      </div>
      {writing && (
        <form
          className="space-y-2.5"
          onSubmit={async (e) => {
            e.preventDefault()
            setError(null)
            const r = await send('POST', `/api/subjects/${subjectKey}/notes`, v)
            if (!r.ok) return setError(String(r.data.error ?? 'Could not save'))
            setV({ title: '', body: '' })
            setWriting(false)
            router.refresh()
          }}
        >
          <input required maxLength={160} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="Title" className={field} />
          <textarea required rows={6} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} placeholder="Write the notes. Use - for points and **bold** for key terms." className={cn(field, 'h-auto py-2 leading-relaxed')} />
          <button type="submit" className="inline-flex h-10 items-center gap-2 rounded-full bg-night px-4 text-sm font-semibold text-on-night">
            Save notes
          </button>
        </form>
      )}
      <Err e={error} />
    </div>
  )
}

export function NewQuizForm({ subjectKey }: { subjectKey: string }) {
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  return (
    <form
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        const r = await send('POST', `/api/subjects/${subjectKey}/quizzes`, { title })
        setBusy(false)
        if (!r.ok) return setError(String(r.data.error ?? 'Could not create'))
        router.push(`/subjects/${subjectKey}/quizzes/${String(r.data.id)}`)
      }}
    >
      <div className="flex gap-2">
        <input required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Quiz name" className={field} />
        <button type="submit" disabled={busy} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-night px-4 text-sm font-semibold text-on-night disabled:opacity-60">
          <Plus className="size-4" aria-hidden /> New quiz
        </button>
      </div>
      <Err e={error} />
    </form>
  )
}

export function QuizControls({ quizId, published, backHref }: { quizId: string; published: boolean; backHref: string }) {
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const run = async (method: string, body?: unknown) => {
    setBusy(true)
    setError(null)
    const r = await send(method, `/api/subjects/quizzes/${quizId}`, body)
    setBusy(false)
    if (!r.ok) return setError(String(r.data.error ?? 'Something went wrong'))
    if (method === 'DELETE') router.push(backHref)
    else router.refresh()
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => run('PATCH', { published: !published })}
          className={cn('inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold disabled:opacity-60', published ? 'border border-border bg-surface' : 'bg-[#f2b705] text-[color:var(--pc-on-color)]')}
        >
          {published ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          {published ? 'Move to draft' : 'Publish to students'}
        </button>
        {confirm ? (
          <>
            <button type="button" disabled={busy} onClick={() => run('DELETE')} className="inline-flex h-10 items-center rounded-full bg-red-600 px-4 text-sm font-semibold text-white">
              Delete quiz and results
            </button>
            <button type="button" onClick={() => setConfirm(false)} className="inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-semibold">
              Cancel
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirm(true)} className="inline-flex size-10 items-center justify-center rounded-full border border-border text-muted-foreground hover:text-red-600" aria-label="Delete quiz">
            <Trash2 className="size-4" aria-hidden />
          </button>
        )}
      </div>
      <Err e={error} />
    </div>
  )
}

export function DeleteNote({ noteId, after }: { noteId: string; after?: string }) {
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        await send('DELETE', `/api/subjects/notes/${noteId}`)
        if (after) router.push(after)
        else router.refresh()
      }}
      aria-label="Delete notes"
      className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-red-600"
    >
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
    </button>
  )
}
