'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, ArrowUpDown, Check, CopyMinus, FileText, Loader2, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import { Err, box, call, dark, field, iconBtn, label, moved, plural, soft } from '@/components/advanced-topics/shared'
import { cn } from '@/lib/utils'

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
const fileName = (name: string) => name || 'Typed in by hand'

interface Topic {
  id: string
  title: string
  durationMinutes: number
  questionLimit: number | null
  attempts: number
}

/**
 * One topic, for the director: its settings, the files it came from (in order) and every question. From `lg`
 * the settings stay in a column on the left while the questions scroll beside them.
 */
export function TopicManager({ topic, questions, files, locked, preview }: { /** The "try the exam" button. */ preview?: React.ReactNode; topic: Topic; questions: EditableQuestion[]; files: { name: string; questions: number }[]; /** Students have started: the questions can no longer change. */ locked: boolean }) {
  const [v, setV] = useState({ title: topic.title, durationMinutes: String(topic.durationMinutes), questionLimit: topic.questionLimit === null ? '' : String(topic.questionLimit) })
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<{ at: string; text: string } | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [arranging, setArranging] = useState(false)
  const [order, setOrder] = useState<string[] | null>(null)
  const [hand, setHand] = useState(false)
  const [q, setQ] = useState(BLANK)
  /** The question being corrected; null while typing a new one. */
  const [editing, setEditing] = useState<string | null>(null)
  const router = useRouter()
  const base = `/api/advanced-topics/topics/${topic.id}`

  async function run(what: string, fn: () => Promise<void>) {
    setBusy(what)
    setError(null)
    try {
      await fn()
      router.refresh()
    } catch (e) {
      setOrder(null)
      setError({ at: what.startsWith('q') ? 'questions' : what, text: e instanceof Error ? e.message : 'Something went wrong' })
    } finally {
      setBusy(null)
    }
  }
  const errorAt = (at: string) => <Err error={error?.at === at ? error.text : null} />
  const spin = (what: string) => (busy === what ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null)

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    return run('save', async () => {
      await call(base, 'PATCH', v)
      setSaved(true)
    })
  }
  const change = (p: Partial<typeof v>) => {
    setSaved(false)
    setV({ ...v, ...p })
  }

  // The order just chosen shows at once; a file added since is not in it, so it goes at the end.
  const shownFiles = order ? [...order.flatMap((n) => files.find((f) => f.name === n) ?? []), ...files.filter((f) => !order.includes(f.name))] : files
  const move = (i: number, by: -1 | 1) => {
    const next = moved(shownFiles.map((f) => f.name), i, by)
    setOrder(next)
    return run('files', async () => void (await call(`${base}/file-order`, 'PUT', { files: next })))
  }

  const merge = () => {
    if (!window.confirm('Find questions that are in this topic twice and remove the extra ones? This cannot be undone.')) return
    return run('merge', async () => {
      setNote(null)
      const out = (await call(`${base}/repeats`, 'POST')) as { removed: number }
      setNote(out.removed ? `${plural(out.removed, 'repeated question')} removed.` : 'No repeated questions found.')
    })
  }

  const remove = () => {
    const results = topic.attempts > 0 ? ` and ${plural(topic.attempts, 'student result')}` : ''
    if (!window.confirm(`Remove “${topic.title}”, its questions${results}? This cannot be undone.`)) return
    return run('remove', async () => {
      await call(base, 'DELETE')
      router.push('/advanced-topics')
    })
  }

  const closeForm = () => {
    setHand(false)
    setEditing(null)
    setQ(BLANK)
  }
  const submitQuestion = (e: React.FormEvent) => {
    e.preventDefault()
    return run('qhand', async () => {
      if (editing) await call(`${base}/questions/${editing}`, 'PATCH', q)
      else await call(`${base}/questions`, 'POST', q)
      // A correction closes; typing new ones keeps the empty form open for the next.
      if (editing) closeForm()
      else setQ(BLANK)
    })
  }
  const startEdit = (x: EditableQuestion) => {
    setEditing(x.id)
    setQ({ text: x.text, options: x.options, correctIndex: x.correctIndex, explanation: x.explanation ?? '' })
    setHand(true)
  }
  const toggleNew = () => {
    if (hand && !editing) return closeForm()
    setEditing(null)
    setQ(BLANK)
    setHand(true)
  }

  const form = (
    <form onSubmit={submitQuestion} className="space-y-2 rounded-2xl border-2 border-[#1e3a8a]/30 bg-[#f4f6fb] p-3">
      <label className={label}>
        Question
        <textarea required rows={3} value={q.text} onChange={(e) => setQ({ ...q, text: e.target.value })} className={cn(field, 'h-auto py-2')} />
      </label>
      <p className="text-xs font-bold text-muted-foreground">Options (mark the right one)</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {q.options.map((o, i) => (
          <label key={i} className="flex items-center gap-2 text-xs font-bold">
            <input type="radio" className="size-5 shrink-0" name={`correct-${topic.id}`} checked={q.correctIndex === i} onChange={() => setQ({ ...q, correctIndex: i })} aria-label={`Option ${'ABCD'[i]} is correct`} />
            <input value={o} onChange={(e) => setQ({ ...q, options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} placeholder={`Option ${'ABCD'[i]}`} className={field} />
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={busy !== null} className={dark}>
          {spin('qhand')} {editing ? 'Save question' : 'Add question'}
        </button>
        <button type="button" onClick={closeForm} className={soft}>
          Close
        </button>
      </div>
    </form>
  )

  const removal = (
    <>
      <button type="button" onClick={remove} disabled={busy !== null} className={cn(soft, 'w-full bg-red-50 text-red-700 sm:w-auto lg:w-full')}>
        <Trash2 className="size-4" aria-hidden /> Remove this topic
      </button>
      {errorAt('remove')}
    </>
  )

  return (
    <div className="space-y-3 lg:space-y-4">
      {locked && (
        <p className="flex items-center gap-2.5 rounded-2xl bg-[#fff1bf] px-4 py-3 text-sm font-bold text-[#0a1a3f]">
          <Lock className="size-4 shrink-0" aria-hidden /> Students have started this exam, so its questions can no longer change.
        </p>
      )}

      <div className="space-y-3 lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-4 lg:space-y-0 xl:grid-cols-[25rem_minmax(0,1fr)]">
      <div className="space-y-3 lg:space-y-4">
      {preview}
      <form onSubmit={save} className={box}>
        <h2 className="mb-3 text-base font-extrabold">Exam settings</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_8rem] lg:grid-cols-2">
          <label className={cn(label, 'max-sm:col-span-2 lg:col-span-2')}>
            Topic name
            <input value={v.title} maxLength={120} onChange={(e) => change({ title: e.target.value })} className={field} />
          </label>
          <label className={label}>
            Questions in exam
            <input type="number" min={1} max={500} placeholder={`All ${questions.length}`} disabled={locked} value={v.questionLimit} onChange={(e) => change({ questionLimit: e.target.value })} className={field} />
          </label>
          <label className={label}>
            Minutes
            <input type="number" min={1} max={300} value={v.durationMinutes} onChange={(e) => change({ durationMinutes: e.target.value })} className={field} />
          </label>
        </div>
        <button type="submit" disabled={busy !== null} className={cn(dark, 'mt-3 max-sm:w-full lg:w-full')}>
          {spin('save')} {saved ? 'Saved' : 'Save'}
        </button>
        {errorAt('save')}
      </form>

      {files.length > 0 && (
        <section className={box}>
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-base font-extrabold">Files in this topic</h2>
            {files.length > 1 && !locked && (
              <button type="button" onClick={() => setArranging((a) => !a)} className={cn(soft, 'h-10')}>
                {arranging ? <Check className="size-4" aria-hidden /> : <ArrowUpDown className="size-4" aria-hidden />}
                {arranging ? 'Done' : 'Arrange'}
                {spin('files')}
              </button>
            )}
          </div>
          <ol className="space-y-1.5">
            {shownFiles.map((f, i) => (
              <li key={f.name} className="flex items-center gap-3 rounded-2xl bg-[#f4f6fb] px-3 py-2.5">
                <FileText className="size-5 shrink-0 text-[#1b3380]" aria-hidden />
                <span className="min-w-0 flex-1 text-sm font-bold [overflow-wrap:anywhere]">{fileName(f.name)}</span>
                <span className="shrink-0 text-sm font-extrabold tabular-nums">{f.questions} Q</span>
                {arranging && !locked && (
                  <>
                    <button type="button" disabled={busy !== null || i === 0} onClick={() => move(i, -1)} className={iconBtn} aria-label={`Move ${fileName(f.name)} up`}>
                      <ArrowUp className="size-5" aria-hidden />
                    </button>
                    <button type="button" disabled={busy !== null || i === shownFiles.length - 1} onClick={() => move(i, 1)} className={iconBtn} aria-label={`Move ${fileName(f.name)} down`}>
                      <ArrowDown className="size-5" aria-hidden />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ol>
          {errorAt('files')}
        </section>
      )}

      <div className="hidden lg:block">{removal}</div>
      </div>

      <section className={box}>
        <div className="lg:flex lg:min-h-11 lg:items-center lg:justify-between lg:gap-3">
        <h2 className="text-base font-extrabold lg:text-lg">{plural(questions.length, 'question')}</h2>
        {!locked && (
          <div className="mt-2 flex flex-wrap gap-2 lg:mt-0">
            <button type="button" onClick={toggleNew} className={soft}>
              <Plus className="size-4" aria-hidden /> Add a question
            </button>
            {questions.length > 1 && (
              <button type="button" onClick={merge} disabled={busy !== null} className={soft}>
                {spin('merge') ?? <CopyMinus className="size-4" aria-hidden />}
                {busy === 'merge' ? 'Checking… about a minute' : 'Remove repeated questions'}
              </button>
            )}
          </div>
        )}
        </div>
        {note && (
          <p role="status" className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">
            {note}
          </p>
        )}
        {errorAt('merge')}
        {errorAt('questions')}
        {hand && !editing && !locked && <div className="mt-3">{form}</div>}

        <ol className="mt-3 grid gap-2 2xl:grid-cols-2">
          {questions.map((x, i) =>
            editing === x.id && !locked ? (
              <li key={x.id} className="2xl:col-span-2">{form}</li>
            ) : (
              <li key={x.id} className="flex items-start gap-3 rounded-2xl bg-[#f4f6fb] px-3 py-2.5">
                <span className="mt-0.5 flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg bg-surface px-1 text-xs font-extrabold text-[#1b3380] tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">
                  {x.text}
                  <span className="mt-1 flex items-start gap-1.5 text-xs font-bold text-emerald-700">
                    <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {x.options[x.correctIndex]}
                  </span>
                  {x.checkAnswer && <span className="mt-1 inline-block rounded-full bg-[#fff1bf] px-2 py-0.5 text-[11px] font-bold text-[#0a1a3f]">Please check: the AI chose this answer</span>}
                  {x.mlNote && <span className="mt-1 block text-[11px] text-muted-foreground">Check Malayalam: {x.mlNote}</span>}
                </span>
                {!locked && (
                  <span className="flex shrink-0 gap-1.5 max-sm:flex-col">
                    <button type="button" disabled={busy !== null} onClick={() => startEdit(x)} className={cn(iconBtn, 'bg-surface')} aria-label={`Edit question ${i + 1}`}>
                      <Pencil className="size-4" aria-hidden />
                    </button>
                    <button type="button" disabled={busy !== null} onClick={() => run(`q${x.id}`, async () => void (await call(`${base}/questions/${x.id}`, 'DELETE')))} className={cn(iconBtn, 'bg-surface text-red-600')} aria-label={`Remove question ${i + 1}`}>
                      {spin(`q${x.id}`) ?? <Trash2 className="size-4" aria-hidden />}
                    </button>
                  </span>
                )}
              </li>
            ),
          )}
        </ol>
      </section>
      </div>
      <div className="lg:hidden">{removal}</div>
    </div>
  )
}
