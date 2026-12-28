'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, FileText, FileUp, Loader2, Trash2, TriangleAlert } from 'lucide-react'
import { Err, box, call, dark, field, iconBtn, label, plural } from '@/components/advanced-topics/shared'
import { CardTitle, PC } from '@/components/porcelain/ui'
import { cn } from '@/lib/utils'

/** The director's switch: shows or hides Advanced Topics for everyone. */
export function CourseSwitch({ enabled, className }: { enabled: boolean; className?: string }) {
  const [on, setOn] = useState(enabled)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function flip() {
    setBusy(true)
    setError(null)
    try {
      await call('/api/advanced-topics', 'PATCH', { enabled: !on })
      setOn(!on)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change it')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={className}>
      <button type="button" role="switch" aria-checked={on} onClick={flip} disabled={busy} className="flex items-center gap-3 text-left disabled:opacity-60">
        <span className={cn('relative h-6 w-11 shrink-0 rounded-full transition', on ? 'bg-[#1e3a8a]' : 'bg-[#c9cddc]')}>
          <span className={cn('absolute top-0.5 size-5 rounded-full transition-all', on ? 'left-[22px] bg-[#f2b705]' : 'left-0.5 bg-white')} />
        </span>
        <span className="text-sm font-bold">{on ? 'Students can see it' : 'Hidden from students'}</span>
      </button>
      <Err error={error} />
    </div>
  )
}

/** The line under the name, on Home and on the page. */
export function SubtitleForm({ subtitle }: { subtitle: string | null }) {
  const [v, setV] = useState(subtitle ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const router = useRouter()

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await call('/api/advanced-topics', 'PATCH', { subtitle: v })
      setSaved(true)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
      <input aria-label="Line under the name" value={v} maxLength={160} onChange={(e) => (setSaved(false), setV(e.target.value))} className={field} />
      <div>
        <button type="submit" disabled={busy} className={cn(dark, 'max-sm:w-full')}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {saved ? 'Saved' : 'Save'}
        </button>
        <Err error={error} />
      </div>
    </form>
  )
}

const ACCEPT = 'application/pdf,image/*,.docx,.xlsx,.csv,.txt'

interface FileState {
  name: string
  status: 'waiting' | 'sending' | 'reading' | 'done' | 'failed'
  note?: string
}

const STATUS = { waiting: 'Waiting', sending: 'Sending…', reading: 'Reading…', done: 'Done', failed: 'Failed' } as const

/**
 * The director's one upload button: pick one or many files (each file makes one topic). Each goes
 * to the bucket, the AI names its topics and copies the questions in, and the file is deleted. Repeats are
 * taken out and the other language is added by the server: nothing else to press.
 */
export function UploadFiles() {
  const input = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<FileState[]>([])
  const [busy, setBusy] = useState(false)
  const [choice, setChoice] = useState({ questionLimit: '', durationMinutes: '' })
  const router = useRouter()
  const patch = (i: number, p: Partial<FileState>) => setFiles((fs) => fs.map((f, j) => (j === i ? { ...f, ...p } : f)))

  async function one(file: File, i: number) {
    patch(i, { status: 'sending' })
    const meta = { filename: file.name, contentType: file.type }
    const signed = (await call('/api/advanced-topics/import/presign', 'POST', { ...meta, bytes: file.size })) as { url: string; key: string; requiredHeaders: Record<string, string> }
    const put = await fetch(signed.url, { method: 'PUT', headers: signed.requiredHeaders, body: file })
    if (!put.ok) throw new Error('The upload did not go through. Try again.')
    patch(i, { status: 'reading' })
    const out = (await call('/api/advanced-topics/import', 'POST', { ...meta, ...choice, key: signed.key })) as { topics: { title: string; added: number }[]; skipped: number; repeated: number; unreadPages: number[] }
    const list = out.topics.map((t) => `${t.title}: ${plural(t.added, 'question')}`).join(' · ')
    patch(i, { status: 'done', note: [list, out.repeated ? `${out.repeated} repeated, left out` : '', out.skipped ? `${out.skipped} skipped` : '', out.unreadPages.length ? `Could not read page ${out.unreadPages.join(', ')}. Check the questions there and add any that are missing by hand` : ''].filter(Boolean).join(' · ') })
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = [...(e.target.files ?? [])]
    e.target.value = ''
    if (picked.length === 0) return
    setFiles(picked.map((f) => ({ name: f.name, status: 'waiting' })))
    setBusy(true)
    for (const [i, f] of picked.entries()) {
      try {
        await one(f, i)
      } catch (err) {
        patch(i, { status: 'failed', note: err instanceof Error ? err.message : 'Something went wrong' })
      }
      router.refresh()
    }
    setBusy(false)
  }

  return (
    <section className={box}>
      <input ref={input} type="file" multiple accept={ACCEPT} onChange={onPick} className="sr-only" aria-label="Question files" />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed border-[#1e3a8a]/40 bg-[#f4f6fb] px-4 py-6 text-center transition lg:py-16 hover:border-[#1e3a8a] disabled:opacity-70">
        <span className="flex size-12 items-center justify-center rounded-full bg-[#1e3a8a] text-white">
          {busy ? <Loader2 className="size-6 animate-spin" aria-hidden /> : <FileUp className="size-6" aria-hidden />}
        </span>
        <span className="text-base font-extrabold">{busy ? 'Reading your files. Keep this page open.' : 'Upload question files'}</span>
        <span className="text-xs font-semibold text-muted-foreground">PDF, photo or Word · English</span>
      </button>

      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-bold text-[#1b3380]">Set number of questions and time (optional)</summary>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:max-w-sm">
          <label className={label}>
            Questions per exam
            <input type="number" min={1} max={500} placeholder="All" value={choice.questionLimit} onChange={(e) => setChoice({ ...choice, questionLimit: e.target.value })} className={field} />
          </label>
          <label className={label}>
            Minutes
            <input type="number" min={1} max={300} placeholder="Auto" value={choice.durationMinutes} onChange={(e) => setChoice({ ...choice, durationMinutes: e.target.value })} className={field} />
          </label>
        </div>
      </details>

      {files.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {files.map((f, i) => (
            <li key={i} className={cn('flex items-start gap-2.5 rounded-2xl bg-[#f4f6fb] px-3 py-2.5 text-xs', f.status === 'failed' && 'bg-red-50 text-red-700')}>
              {f.status === 'done' ? <CheckCircle2 className="size-5 shrink-0 text-emerald-600" aria-hidden /> : f.status === 'failed' ? <TriangleAlert className="size-5 shrink-0" aria-hidden /> : <Loader2 className="size-5 shrink-0 animate-spin text-[#1b3380]" aria-hidden />}
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <b className="text-[13px]">{f.name}</b>
                {f.note && <span className="block font-semibold text-muted-foreground">{f.note}</span>}
              </span>
              <span className="shrink-0 font-bold">{STATUS[f.status]}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Every file that has been read, each with a way to take it back. */
export function UploadedFiles({ files }: { files: { name: string; questions: number; topics: string }[] }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function remove(name: string, questions: number) {
    if (!window.confirm(`Remove the ${questions} questions read from “${name}”? Topics left empty are removed too, with their results. This cannot be undone.`)) return
    setBusy(name)
    setError(null)
    try {
      await call('/api/advanced-topics/files', 'DELETE', { filename: name })
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove it')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className={box}>
      <div className="mb-4">
        <CardTitle icon={<FileText className="size-5" aria-hidden />} color={PC.sky} title="Uploaded files" />
      </div>
      {files.length === 0 && <p className="text-sm text-muted-foreground">No files yet.</p>}
      <ul className="space-y-1.5">
        {files.map((f) => (
          <li key={f.name} className="flex items-center gap-3 rounded-2xl bg-[#f4f6fb] px-3 py-2.5">
            <FileText className="size-5 shrink-0 text-[#1b3380]" aria-hidden />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <b className="text-sm">{f.name}</b>
              <span className="block text-xs font-semibold text-muted-foreground">
                {plural(f.questions, 'question')} · {f.topics}
              </span>
            </span>
            <button type="button" disabled={busy !== null} onClick={() => remove(f.name, f.questions)} className={cn(iconBtn, 'text-red-600')} aria-label={`Remove ${f.name}`}>
              {busy === f.name ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
      <Err error={error} />
    </section>
  )
}
