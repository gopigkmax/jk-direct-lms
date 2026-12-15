'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, FileUp, Loader2, Plus, Trash2 } from 'lucide-react'
import { DatePicker } from '@/components/ui/date-picker'
import { cn } from '@/lib/utils'

const field = 'h-10 w-full min-w-0 rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface px-3 text-sm outline-none focus-visible:border-[#14153b] focus-visible:ring-2 focus-visible:ring-[#2757b8]/30'
const label = 'block space-y-1 text-xs font-semibold text-muted-foreground'
const btn = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-bold transition hover:opacity-90 disabled:opacity-60'
const dark = cn(btn, 'bg-night text-on-night')
const soft = cn(btn, 'bg-[#EEF0F8] text-fg')

async function call(url: string, method: string, body?: unknown): Promise<unknown> {
  const res = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new Error(res.status === 503 ? 'Uploads or reading are not set up yet.' : (data.error ?? 'Something went wrong'))
  return data
}

function Err({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-xs font-semibold text-red-600">
      {error}
    </p>
  ) : null
}

/** The director's switch: shows or hides the crash course for everyone. */
export function CourseSwitch({ enabled, className }: { enabled: boolean; className?: string }) {
  const [on, setOn] = useState(enabled)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function flip() {
    setBusy(true)
    setError(null)
    try {
      await call('/api/crash-course', 'PATCH', { enabled: !on })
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
        <span className={cn('relative h-6 w-11 shrink-0 rounded-full transition', on ? 'bg-night' : 'bg-[#c9cddc]')}>
          <span className={cn('absolute top-0.5 size-5 rounded-full transition-all', on ? 'left-[22px] bg-[#f2b705]' : 'left-0.5 bg-white')} />
        </span>
        <span className="text-sm font-bold">{on ? 'Showing on Home' : 'Hidden from Home'}</span>
      </button>
      <Err error={error} />
    </div>
  )
}

/** The banner's words and the exam date. */
export function BannerForm({ heading, subtitle, examOn }: { heading: string; subtitle: string | null; examOn: string | null }) {
  const [v, setV] = useState({ heading, subtitle: subtitle ?? '', examOn: examOn ?? '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const router = useRouter()

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await call('/api/crash-course', 'PATCH', { heading: v.heading, subtitle: v.subtitle, examOn: v.examOn })
      setSaved(true)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
      <label className={label}>
        Heading
        <input value={v.heading} maxLength={80} required onChange={(e) => (setSaved(false), setV({ ...v, heading: e.target.value }))} className={field} />
      </label>
      <label className={label}>
        Exam date (it hides itself after that night)
        <DatePicker ariaLabel="Exam date" value={v.examOn} onChange={(d) => (setSaved(false), setV({ ...v, examOn: d }))} />
      </label>
      <label className={cn(label, 'sm:col-span-2')}>
        Line under the heading (optional)
        <input value={v.subtitle} maxLength={160} onChange={(e) => (setSaved(false), setV({ ...v, subtitle: e.target.value }))} className={field} />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={busy} className={dark}>
          {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
          {saved ? 'Saved' : 'Save banner'}
        </button>
        <Err error={error} />
      </div>
    </form>
  )
}

/** Name and time limit for a new topic. */
export function AddTopic() {
  const [open, setOpen] = useState(false)
  const [v, setV] = useState({ title: '', durationMinutes: '20' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function add(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await call('/api/crash-course/topics', 'POST', v)
      setV({ title: '', durationMinutes: '20' })
      setOpen(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the topic')
    } finally {
      setBusy(false)
    }
  }

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={dark}>
        <Plus className="size-4" aria-hidden /> Add topic
      </button>
    )
  return (
    <form onSubmit={add} className="grid w-full gap-2 sm:grid-cols-[1fr_7rem_auto] sm:items-end">
      <label className={label}>
        Topic name
        <input autoFocus required maxLength={120} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="Company Law · Basics" className={field} />
      </label>
      <label className={label}>
        Minutes
        <input type="number" required min={1} max={300} value={v.durationMinutes} onChange={(e) => setV({ ...v, durationMinutes: e.target.value })} className={field} />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={dark}>
          {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden />} Add
        </button>
        <button type="button" onClick={() => setOpen(false)} className={soft}>
          Cancel
        </button>
      </div>
      <div className="sm:col-span-3">
        <Err error={error} />
      </div>
    </form>
  )
}

export interface EditableQuestion {
  id: string
  text: string
}

const ACCEPT = 'application/pdf,image/*,.docx,.xlsx,.csv'

/** One topic's editor, opened in place: its name and time, the questions, an upload that is read by the AI, and typing one in. */
export function TopicEditor({ topic, questions, locked }: { topic: { id: string; title: string; durationMinutes: number; attempts: number }; questions: EditableQuestion[]; /** Students have started: the questions can no longer change. */ locked: boolean }) {
  const [open, setOpen] = useState(false)
  const [v, setV] = useState({ title: topic.title, durationMinutes: String(topic.durationMinutes) })
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [hand, setHand] = useState(false)
  const [q, setQ] = useState({ text: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' })
  const input = useRef<HTMLInputElement>(null)
  const router = useRouter()
  const base = `/api/crash-course/topics/${topic.id}`

  async function run(what: string, fn: () => Promise<void>) {
    setBusy(what)
    setError(null)
    setNote(null)
    try {
      await fn()
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setBusy(null)
    }
  }

  const save = () => run('save', async () => void (await call(base, 'PATCH', v)))
  const remove = () => {
    if (!window.confirm(`Remove “${topic.title}” and its questions? This cannot be undone.`)) return
    return run('remove', async () => void (await call(base, 'DELETE')))
  }
  const removeQuestion = (id: string) => run(`q${id}`, async () => void (await call(`${base}/questions/${id}`, 'DELETE')))

  const upload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    return run('upload', async () => {
      const meta = { filename: file.name, contentType: file.type }
      const signed = (await call(`${base}/question-paper/presign`, 'POST', { ...meta, bytes: file.size })) as { url: string; key: string; requiredHeaders: Record<string, string> }
      const put = await fetch(signed.url, { method: 'PUT', headers: signed.requiredHeaders, body: file })
      if (!put.ok) throw new Error('The upload did not go through. Try again.')
      const out = (await call(`${base}/question-paper`, 'POST', { ...meta, key: signed.key })) as { added: number; skipped: number }
      setNote(`${out.added} questions added${out.skipped ? `, ${out.skipped} skipped (no sure answer, or already there)` : ''}. The file was deleted.`)
    })
  }

  const addByHand = (e: React.FormEvent) => {
    e.preventDefault()
    return run('hand', async () => {
      await call(`${base}/questions`, 'POST', q)
      setQ({ text: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' })
    })
  }

  return (
    <div className="border-t border-border pt-3">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between text-[13px] font-bold">
        Edit topic and questions ({questions.length})
        <ChevronDown className={cn('size-4 transition', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_6rem_auto] sm:items-end">
            <label className={label}>
              Name
              <input value={v.title} maxLength={120} onChange={(e) => setV({ ...v, title: e.target.value })} className={field} />
            </label>
            <label className={label}>
              Minutes
              <input type="number" min={1} max={300} value={v.durationMinutes} onChange={(e) => setV({ ...v, durationMinutes: e.target.value })} className={field} />
            </label>
            <button type="button" onClick={save} disabled={busy !== null} className={dark}>
              {busy === 'save' && <Loader2 className="size-3.5 animate-spin" aria-hidden />} Save
            </button>
          </div>

          {locked ? (
            <p className="rounded-xl bg-[#fff1bf] px-3 py-2 text-xs font-semibold">Students have started this topic, so its questions are locked.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <input ref={input} type="file" accept={ACCEPT} onChange={upload} className="sr-only" aria-label="Question paper" />
              <button type="button" disabled={busy !== null} onClick={() => input.current?.click()} className={dark}>
                {busy === 'upload' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <FileUp className="size-3.5" aria-hidden />}
                {busy === 'upload' ? 'Reading the paper…' : 'Upload questions'}
              </button>
              <button type="button" onClick={() => setHand((h) => !h)} className={soft}>
                <Plus className="size-3.5" aria-hidden /> Type one in
              </button>
            </div>
          )}
          {busy === 'upload' && <p className="text-xs text-muted-foreground">Reading takes a minute or two. Keep this page open.</p>}
          {note && <p className="text-xs font-semibold text-emerald-700">{note}</p>}
          <Err error={error} />

          {hand && !locked && (
            <form onSubmit={addByHand} className="space-y-2 rounded-xl bg-[#f4f6fb] p-3">
              <label className={label}>
                Question
                <textarea required rows={2} value={q.text} onChange={(e) => setQ({ ...q, text: e.target.value })} className={cn(field, 'h-auto py-2')} />
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                {q.options.map((o, i) => (
                  <label key={i} className="flex items-center gap-2 text-xs font-bold">
                    <input type="radio" name={`correct-${topic.id}`} checked={q.correctIndex === i} onChange={() => setQ({ ...q, correctIndex: i })} aria-label={`Option ${'ABCD'[i]} is correct`} />
                    <input value={o} onChange={(e) => setQ({ ...q, options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} placeholder={`Option ${'ABCD'[i]}`} className={field} />
                  </label>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">Tick the circle beside the right answer.</p>
              <button type="submit" disabled={busy !== null} className={dark}>
                {busy === 'hand' && <Loader2 className="size-3.5 animate-spin" aria-hidden />} Add question
              </button>
            </form>
          )}

          {questions.length > 0 && (
            <ol className="max-h-56 space-y-1 overflow-y-auto pr-1">
              {questions.map((x, i) => (
                <li key={x.id} className="flex items-start gap-2 rounded-lg bg-[#f4f6fb] px-2.5 py-1.5 text-[13px]">
                  <span className="mt-0.5 w-5 shrink-0 font-bold text-[#1b3380]">{i + 1}.</span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{x.text}</span>
                  {!locked && (
                    <button type="button" disabled={busy !== null} onClick={() => removeQuestion(x.id)} className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted" aria-label={`Remove question ${i + 1}`}>
                      {busy === `q${x.id}` ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Trash2 className="size-3.5" aria-hidden />}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          )}

          {topic.attempts === 0 && !locked && (
            <button type="button" onClick={remove} disabled={busy !== null} className="text-xs font-bold text-red-600">
              Remove this topic
            </button>
          )}
        </div>
      )}
    </div>
  )
}
