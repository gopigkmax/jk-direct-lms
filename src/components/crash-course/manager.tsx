'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, FileText, FileUp, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { DatePicker } from '@/components/ui/date-picker'
import { cn } from '@/lib/utils'

const field = 'h-10 w-full min-w-0 rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface px-3 text-sm outline-none focus-visible:border-[#14153b] focus-visible:ring-2 focus-visible:ring-[#2757b8]/30'
const label = 'block space-y-1 text-xs font-semibold text-muted-foreground'
const btn = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-bold transition hover:opacity-90 disabled:opacity-60'
const dark = cn(btn, 'bg-night text-on-night')
const soft = cn(btn, 'bg-[#EEF0F8] text-fg')

/** Puts every question still without Malayalam into both languages, a few at a time. */
async function translateAll(onProgress: (left: number) => void): Promise<number> {
  for (;;) {
    const out = (await call('/api/crash-course/translate', 'POST')) as { translated: number; remaining: number }
    if (out.remaining === 0 || out.translated === 0) return out.remaining
    onProgress(out.remaining)
  }
}

/** For questions that have no Malayalam yet. */
export function AddMalayalam({ missing }: { missing: number }) {
  const [left, setLeft] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  if (missing === 0) return null

  async function run() {
    setLeft(missing)
    setError(null)
    try {
      const failed = await translateAll(setLeft)
      if (failed > 0) setError(`${failed} could not be translated. Try again.`)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not translate')
    } finally {
      setLeft(null)
    }
  }

  return (
    <div>
      <button type="button" onClick={run} disabled={left !== null} className={cn(soft, 'h-10 w-full sm:w-auto')}>
        {left !== null && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
        {left !== null ? `Translating… ${left} left` : `Add Malayalam (${missing})`}
      </button>
      <Err error={error} />
    </div>
  )
}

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
        Exam name
        <input value={v.heading} maxLength={80} required onChange={(e) => (setSaved(false), setV({ ...v, heading: e.target.value }))} className={field} />
      </label>
      <label className={label}>
        Exam date
        <DatePicker ariaLabel="Exam date" value={v.examOn} onChange={(d) => (setSaved(false), setV({ ...v, examOn: d }))} />
      </label>
      <label className={cn(label, 'sm:col-span-2')}>
        Subtitle
        <input value={v.subtitle} maxLength={160} onChange={(e) => (setSaved(false), setV({ ...v, subtitle: e.target.value }))} className={field} />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={busy} className={dark}>
          {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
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

/**
 * The director's one upload button: pick one or many files (a PDF can hold one topic or several). Each goes
 * to the bucket, the AI names its topics and copies the questions in, and the file is deleted.
 */
export function UploadFiles() {
  const input = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<FileState[]>([])
  const [busy, setBusy] = useState(false)
  const [choice, setChoice] = useState({ questionLimit: '', durationMinutes: '' })
  const [translating, setTranslating] = useState<string | null>(null)
  const router = useRouter()
  const patch = (i: number, p: Partial<FileState>) => setFiles((fs) => fs.map((f, j) => (j === i ? { ...f, ...p } : f)))

  async function one(file: File, i: number) {
    patch(i, { status: 'sending' })
    const meta = { filename: file.name, contentType: file.type }
    const signed = (await call('/api/crash-course/import/presign', 'POST', { ...meta, bytes: file.size })) as { url: string; key: string; requiredHeaders: Record<string, string> }
    const put = await fetch(signed.url, { method: 'PUT', headers: signed.requiredHeaders, body: file })
    if (!put.ok) throw new Error('The upload did not go through. Try again.')
    patch(i, { status: 'reading' })
    const out = (await call('/api/crash-course/import', 'POST', { ...meta, ...choice, key: signed.key })) as { topics: { title: string; added: number }[]; skipped: number }
    const list = out.topics.map((t) => `${t.title} (${t.added})`).join(', ')
    patch(i, { status: 'done', note: `${list}${out.skipped ? ` · ${out.skipped} skipped (no sure answer, or already there)` : ''}` })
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
    setTranslating('Translating into Malayalam…')
    try {
      const failed = await translateAll((left) => setTranslating(`Translating into Malayalam… ${left} left`))
      setTranslating(failed > 0 ? `${failed} not translated` : null)
    } catch (e) {
      setTranslating(e instanceof Error ? e.message : 'Could not translate')
    }
    router.refresh()
    setBusy(false)
  }

  return (
    <div className="space-y-2">
      <input ref={input} type="file" multiple accept={ACCEPT} onChange={onPick} className="sr-only" aria-label="Question files" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[10rem_10rem_auto] sm:items-end">
        <label className={label}>
          Questions per exam
          <input type="number" min={1} max={500} placeholder="All" value={choice.questionLimit} onChange={(e) => setChoice({ ...choice, questionLimit: e.target.value })} className={field} />
        </label>
        <label className={label}>
          Minutes
          <input type="number" min={1} max={300} placeholder="Auto" value={choice.durationMinutes} onChange={(e) => setChoice({ ...choice, durationMinutes: e.target.value })} className={field} />
        </label>
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className={cn(dark, 'h-11 max-sm:col-span-2 sm:h-10 sm:justify-self-start')}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileUp className="size-4" aria-hidden />}
          {busy ? 'Working…' : 'Upload PDFs'}
        </button>
      </div>
      {files.length > 0 && (
        <ul className="space-y-1 text-xs">
          {files.map((f, i) => (
            <li key={i} className={cn('flex items-start gap-2 rounded-lg bg-[#f4f6fb] px-2.5 py-1.5', f.status === 'failed' && 'bg-red-50 text-red-700')}>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <b>{f.name}</b>
                {f.note && <span className="block text-muted-foreground">{f.note}</span>}
              </span>
              <span className="shrink-0 font-bold">
                {f.status === 'waiting' ? 'Waiting' : f.status === 'sending' ? 'Sending…' : f.status === 'reading' ? 'Reading topics…' : f.status === 'done' ? 'Done' : 'Failed'}
              </span>
            </li>
          ))}
        </ul>
      )}
      {translating && <p className="text-xs font-semibold">{translating}</p>}
      {busy && <p className="text-xs text-muted-foreground">Keep this page open.</p>}
    </div>
  )
}

/** What has been uploaded, each with a way to take it back. */
export function UploadedFiles({ files }: { files: { name: string; questions: number; topics: string }[] }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  if (files.length === 0) return null

  async function remove(name: string, questions: number) {
    if (!window.confirm(`Remove the ${questions} questions read from “${name}”? Topics left empty are removed too, with their results. This cannot be undone.`)) return
    setBusy(name)
    setError(null)
    try {
      await call('/api/crash-course/files', 'DELETE', { filename: name })
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove it')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-1.5">
      <h3 className="text-[13px] font-bold">Uploaded files</h3>
      <ul className="space-y-1">
        {files.map((f) => (
          <li key={f.name} className="flex items-center gap-2.5 rounded-xl bg-[#f4f6fb] px-3 py-2 text-xs">
            <FileText className="size-4 shrink-0 text-[#1b3380]" aria-hidden />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <b>{f.name}</b>
              <span className="block text-muted-foreground">
                {f.questions} questions · {f.topics}
              </span>
            </span>
            <button type="button" disabled={busy !== null} onClick={() => remove(f.name, f.questions)} className="flex size-9 shrink-0 items-center justify-center rounded-full text-red-600 hover:bg-red-50" aria-label={`Remove ${f.name}`}>
              {busy === f.name ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
      <Err error={error} />
    </div>
  )
}

export interface EditableQuestion {
  id: string
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
  checkAnswer: boolean
  mlNote: string | null
}

const BLANK = { text: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' }

/** One topic's editor, opened in place: its name, time and number of questions; the questions, to correct, remove or add. */
export function TopicEditor({ topic, questions, locked }: { topic: { id: string; title: string; durationMinutes: number; questionLimit: number | null; attempts: number }; questions: EditableQuestion[]; /** Students have started: the questions can no longer change. */ locked: boolean }) {
  const [open, setOpen] = useState(false)
  const [v, setV] = useState({ title: topic.title, durationMinutes: String(topic.durationMinutes), questionLimit: topic.questionLimit === null ? '' : String(topic.questionLimit) })
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [hand, setHand] = useState(false)
  const [q, setQ] = useState(BLANK)
  /** The question being corrected; null while typing a new one. */
  const [editing, setEditing] = useState<string | null>(null)
  const router = useRouter()
  const base = `/api/crash-course/topics/${topic.id}`

  async function run(what: string, fn: () => Promise<void>) {
    setBusy(what)
    setError(null)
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
    const results = topic.attempts > 0 ? ` and ${topic.attempts} students’ results` : ''
    if (!window.confirm(`Remove “${topic.title}”, its questions${results}? This cannot be undone.`)) return
    return run('remove', async () => void (await call(base, 'DELETE')))
  }
  const removeQuestion = (id: string) => run(`q${id}`, async () => void (await call(`${base}/questions/${id}`, 'DELETE')))

  const addByHand = (e: React.FormEvent) => {
    e.preventDefault()
    return run('hand', async () => {
      if (editing) await call(`${base}/questions/${editing}`, 'PATCH', q)
      else await call(`${base}/questions`, 'POST', q)
      // Its Malayalam follows; if translating is not available, the English is still saved.
      await call('/api/crash-course/translate', 'POST').catch(() => undefined)
      setQ(BLANK)
      if (editing) {
        setEditing(null)
        setHand(false)
      }
    })
  }

  const startEdit = (x: EditableQuestion) => {
    setEditing(x.id)
    setQ({ text: x.text, options: x.options, correctIndex: x.correctIndex, explanation: x.explanation ?? '' })
    setHand(true)
  }

  return (
    <div className="border-t border-border pt-3">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between text-[13px] font-bold">
        Edit ({questions.length})
        <ChevronDown className={cn('size-4 transition', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_6rem_9rem_auto] sm:items-end">
            <label className={cn(label, 'max-sm:col-span-2')}>
              Name
              <input value={v.title} maxLength={120} onChange={(e) => setV({ ...v, title: e.target.value })} className={field} />
            </label>
            <label className={label}>
              Minutes
              <input type="number" min={1} max={300} value={v.durationMinutes} onChange={(e) => setV({ ...v, durationMinutes: e.target.value })} className={field} />
            </label>
            <label className={label}>
              Questions
              <input type="number" min={1} max={500} placeholder="All" disabled={locked} value={v.questionLimit} onChange={(e) => setV({ ...v, questionLimit: e.target.value })} className={cn(field, 'disabled:opacity-60')} />
            </label>
            <button type="button" onClick={save} disabled={busy !== null} className={cn(dark, 'max-sm:col-span-2 max-sm:h-11')}>
              {busy === 'save' && <Loader2 className="size-3.5 animate-spin" aria-hidden />} Save
            </button>
          </div>

          {locked ? (
            <p className="rounded-xl bg-[#fff1bf] px-3 py-2 text-xs font-semibold">Students have started this topic, so its questions are locked.</p>
          ) : (
            <button
              type="button"
              onClick={() => {
                setHand((h) => !h || editing !== null)
                setEditing(null)
                setQ(BLANK)
              }}
              className={soft}
            >
              <Plus className="size-3.5" aria-hidden /> Type a question in
            </button>
          )}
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
                            <button type="submit" disabled={busy !== null} className={dark}>
                {busy === 'hand' && <Loader2 className="size-3.5 animate-spin" aria-hidden />} {editing ? 'Save question' : 'Add question'}
              </button>
            </form>
          )}

          {questions.length > 0 && (
            <ol className="max-h-80 space-y-1 overflow-y-auto pr-1">
              {questions.map((x, i) => (
                <li key={x.id} className="flex items-start gap-2 rounded-lg bg-[#f4f6fb] px-2.5 py-1.5 text-[13px]">
                  <span className="mt-0.5 w-5 shrink-0 font-bold text-[#1b3380]">{i + 1}.</span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    {x.text}
                    <span className="mt-0.5 block text-xs font-semibold text-muted-foreground">
                      Answer: {x.options[x.correctIndex]}
                      {x.checkAnswer && <span className="ml-1.5 rounded-full bg-[#fff1bf] px-2 py-0.5 text-[11px] font-bold text-fg">Check: chosen by AI</span>}
                      {x.mlNote && <span className="mt-1 block text-[11px] text-fg">Check Malayalam: {x.mlNote}</span>}
                    </span>
                  </span>
                  {!locked && (
                    <button type="button" disabled={busy !== null} onClick={() => startEdit(x)} className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted" aria-label={`Edit question ${i + 1}`}>
                      <Pencil className="size-3.5" aria-hidden />
                    </button>
                  )}
                  {!locked && (
                    <button type="button" disabled={busy !== null} onClick={() => removeQuestion(x.id)} className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted" aria-label={`Remove question ${i + 1}`}>
                      {busy === `q${x.id}` ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Trash2 className="size-3.5" aria-hidden />}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          )}

          <button type="button" onClick={remove} disabled={busy !== null} className="text-xs font-bold text-red-600">
            Remove this topic
          </button>
        </div>
      )}
    </div>
  )
}
