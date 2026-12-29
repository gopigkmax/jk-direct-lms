'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Eye, EyeOff, Loader2, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import { Err, box, call, dark, field, iconBtn, label, plural, soft } from '@/components/advanced-topics/shared'
import { QuestionPaperImport } from '@/components/exam-papers/question-paper-import'
import { DatePicker } from '@/components/ui/date-picker'
import { MONTHLY_QUESTIONS } from '@/modules/tasks/domain/monthly-exam'
import { cn } from '@/lib/utils'

interface Question {
  id: string
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
  mlNote: string | null
}

interface Exam {
  id: string
  opensOn: string
  closesOn: string
  durationMinutes: number
  published: boolean
}

const BLANK = { text: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' }

/**
 * One month's exam for the director, laid out as an Advanced Topics topic is: the try, opening it to students and the settings
 * in a column on the left, and the question paper with every question beside them.
 */
export function MonthlyExamManager({ exam, questions, oneLanguage, locked, preview, children }: { exam: Exam; questions: Question[]; /** Questions still waiting for their second language. */ oneLanguage: number; /** Students have started: the questions can no longer change. */ locked: boolean; /** The "try the exam" button. */ preview: React.ReactNode; /** Notes and marks, at the foot of the left column. */ children?: React.ReactNode }) {
  const [v, setV] = useState({ opensOn: exam.opensOn, closesOn: exam.closesOn, durationMinutes: String(exam.durationMinutes) })
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<{ at: string; text: string } | null>(null)
  /** 'new' while typing one in, a question's id while correcting it. */
  const [editing, setEditing] = useState<string | null>(null)
  const [q, setQ] = useState(BLANK)
  const router = useRouter()
  const base = `/api/monthly-exams/${exam.id}`

  async function run(at: string, fn: () => Promise<void>) {
    setBusy(at)
    setError(null)
    try {
      await fn()
      router.refresh()
    } catch (e) {
      setError({ at, text: e instanceof Error ? e.message : 'Something went wrong' })
    } finally {
      setBusy(null)
    }
  }
  const errorAt = (at: string) => <Err error={error?.at === at ? error.text : null} />
  const spin = (at: string) => (busy === at ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null)

  const change = (p: Partial<typeof v>) => {
    setSaved(false)
    setV((x) => ({ ...x, ...p }))
  }
  const save = (e: React.FormEvent) => {
    e.preventDefault()
    return run('save', async () => {
      await call(base, 'PATCH', v)
      setSaved(true)
    })
  }
  const toggleOpen = () => {
    if (!exam.published && questions.length !== MONTHLY_QUESTIONS && !window.confirm(`This exam has ${plural(questions.length, 'question')}, not ${MONTHLY_QUESTIONS}. Open it to students anyway?`)) return
    return run('open', async () => void (await call(base, 'PATCH', { published: !exam.published })))
  }
  const clear = () => {
    if (!window.confirm(`Remove all ${plural(questions.length, 'question')} from this exam? This cannot be undone.`)) return
    return run('list', async () => void (await call(`${base}/questions`, 'DELETE')))
  }
  const close = () => {
    setEditing(null)
    setQ(BLANK)
  }
  const submitQuestion = (e: React.FormEvent) => {
    e.preventDefault()
    return run('question', async () => {
      if (editing === 'new') await call(`${base}/questions`, 'POST', q)
      else await call(`${base}/questions/${editing}`, 'PATCH', q)
      // A correction closes; typing new ones keeps the empty form open for the next.
      if (editing === 'new') setQ(BLANK)
      else close()
    })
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
            <input type="radio" className="size-5 shrink-0" name="correct" checked={q.correctIndex === i} onChange={() => setQ({ ...q, correctIndex: i })} aria-label={`Option ${'ABCDEF'[i]} is correct`} />
            <input required value={o} onChange={(e) => setQ({ ...q, options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} placeholder={`Option ${'ABCDEF'[i]}`} className={field} />
          </label>
        ))}
      </div>
      {errorAt('question')}
      <div className="flex gap-2">
        <button type="submit" disabled={busy !== null} className={dark}>
          {spin('question')} {editing === 'new' ? 'Add question' : 'Save question'}
        </button>
        <button type="button" onClick={close} className={soft}>
          Close
        </button>
      </div>
    </form>
  )

  return (
    <div className="space-y-3 lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-4 lg:space-y-0 xl:grid-cols-[25rem_minmax(0,1fr)]">
      <div className="space-y-3 lg:space-y-4">
        {preview}
        <section className={box}>
          <h2 className="text-base font-extrabold">{exam.published ? 'Open to students' : 'Not open to students yet'}</h2>
          {locked ? (
            <p className="mt-1 text-sm font-semibold text-muted-foreground">Students have started, so it stays open.</p>
          ) : (
            <button type="button" onClick={toggleOpen} disabled={busy !== null || (!exam.published && questions.length === 0)} className={cn(exam.published ? soft : dark, 'mt-3 w-full')}>
              {spin('open') ?? (exam.published ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />)}
              {exam.published ? 'Close to students' : questions.length === 0 ? 'Add the questions first' : 'Open to students'}
            </button>
          )}
          {errorAt('open')}
        </section>
        <form onSubmit={save} className={box}>
          <h2 className="mb-3 text-base font-extrabold">Exam settings</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              First day
              <DatePicker ariaLabel="First day" value={v.opensOn} onChange={(opensOn) => change({ opensOn })} />
            </label>
            <label className={label}>
              Last day
              <DatePicker ariaLabel="Last day" value={v.closesOn} min={v.opensOn} onChange={(closesOn) => change({ closesOn })} />
            </label>
            <label className={label}>
              Minutes
              <input type="number" required min={1} max={300} value={v.durationMinutes} onChange={(e) => change({ durationMinutes: e.target.value })} className={field} />
            </label>
          </div>
          <button type="submit" disabled={busy !== null} className={cn(dark, 'mt-3 w-full')}>
            {spin('save')} {saved ? 'Saved' : 'Save'}
          </button>
          {errorAt('save')}
        </form>
        <div className="space-y-4 max-lg:hidden">{children}</div>
      </div>

      <section className={box}>
        <h2 className="text-base font-extrabold lg:text-lg">
          {questions.length} of {MONTHLY_QUESTIONS} questions
        </h2>
        {locked ? (
          <p className="mt-3 flex items-center gap-2.5 rounded-2xl bg-[#fff1bf] px-4 py-3 text-sm font-bold text-[#0a1a3f]">
            <Lock className="size-4 shrink-0" aria-hidden /> Students have started this exam, so its questions can no longer change.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {questions.length < MONTHLY_QUESTIONS && <QuestionPaperImport endpoint={`${base}/question-paper`} />}
            <div className="flex flex-wrap gap-2">
              {questions.length < MONTHLY_QUESTIONS && (
                <button type="button" onClick={() => (editing === 'new' ? close() : (setQ(BLANK), setEditing('new')))} className={soft}>
                  <Plus className="size-4" aria-hidden /> Add a question
                </button>
              )}
              {questions.length > 0 && (
                <button type="button" onClick={clear} disabled={busy !== null} className={cn(soft, 'bg-red-50 text-red-700')}>
                  <Trash2 className="size-4" aria-hidden /> Remove all
                </button>
              )}
            </div>
            {editing === 'new' && form}
          </div>
        )}
        {oneLanguage > 0 && <p className="mt-3 text-xs font-semibold text-muted-foreground">Adding the second language to {oneLanguage} of {questions.length} questions. Refresh in a few minutes.</p>}
        {errorAt('list')}
        <ol className="mt-3 grid gap-2 2xl:grid-cols-2">
          {questions.map((x, i) =>
            editing === x.id && !locked ? (
              <li key={x.id} className="2xl:col-span-2">
                {form}
              </li>
            ) : (
              <li key={x.id} className="flex items-start gap-3 rounded-2xl bg-[#f4f6fb] px-3 py-2.5">
                <span className="mt-0.5 flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg bg-surface px-1 text-xs font-extrabold text-[#1b3380] tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">
                  {x.text}
                  <span className="mt-1 flex items-start gap-1.5 text-xs font-bold text-emerald-700">
                    <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {x.options[x.correctIndex]}
                  </span>
                  {x.mlNote && <span className="mt-1 block text-[11px] text-muted-foreground">Check Malayalam: {x.mlNote}</span>}
                </span>
                {!locked && (
                  <span className="flex shrink-0 gap-1.5 max-sm:flex-col">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => {
                        setQ({ text: x.text, options: x.options, correctIndex: x.correctIndex, explanation: x.explanation ?? '' })
                        setEditing(x.id)
                      }}
                      className={cn(iconBtn, 'bg-surface')}
                      aria-label={`Edit question ${i + 1}`}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </button>
                    <button type="button" disabled={busy !== null} onClick={() => run('list', async () => void (await call(`${base}/questions/${x.id}`, 'DELETE')))} className={cn(iconBtn, 'bg-surface text-red-600')} aria-label={`Remove question ${i + 1}`}>
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </span>
                )}
              </li>
            ),
          )}
        </ol>
      </section>
      <div className="space-y-3 lg:hidden">{children}</div>
    </div>
  )
}
