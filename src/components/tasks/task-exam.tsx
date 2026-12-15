'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Loader2, X } from 'lucide-react'
import { ExamPlayer } from '@/components/exam-player/exam-player'
import { cn } from '@/lib/utils'
import type { ExamQuestionView, TaskExamResult } from '@/modules/tasks/application/use-cases'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

/** `endpoint` is the exam's API base: `/api/tasks/<id>/exam` (weekly) or the monthly current affairs one. */
export function StartExam({ endpoint, questionCount, minutes }: { endpoint: string; questionCount: number; minutes: number }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function start() {
    setBusy(true)
    setError(null)
    const res = await fetch(`${endpoint}/start`, { method: 'POST' })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      setError(body.error ?? 'Could not start the exam')
      setBusy(false)
      return
    }
    router.refresh()
  }

  return (
    <div className="text-center">
      <div className="mx-auto grid max-w-xs grid-cols-2 gap-3">
        <div className="rounded-xl bg-muted/60 p-3">
          <p className="text-2xl font-bold">{questionCount}</p>
          <p className="text-xs text-muted-foreground">questions</p>
        </div>
        <div className="rounded-xl bg-muted/60 p-3">
          <p className="text-2xl font-bold">{minutes}</p>
          <p className="text-xs text-muted-foreground">minutes</p>
        </div>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">One attempt. The timer starts when you press Start.</p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      )}
      <button type="button" onClick={start} disabled={busy} className="pill-btn pill-btn-yellow mt-5 h-12 w-full justify-center text-base disabled:opacity-60 sm:w-56">
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Start exam
      </button>
    </div>
  )
}

/**
 * A timed exam (weekly, or monthly current affairs) in the app's exam screen. The clock comes from the server (it survives a reload)
 * and the chosen answers are kept in this browser, so a reload loses nothing. At zero it hands itself in.
 */
export function ExamRunner({ endpoint, storageKey, title, questions, secondsLeft, compact = false }: { compact?: boolean; endpoint: string; /** Where this browser keeps the chosen answers. */ storageKey: string; title: string; questions: ExamQuestionView[]; secondsLeft: number }) {
  const [result, setResult] = useState<TaskExamResult | null>(null)
  const router = useRouter()

  async function submit(answers: (number | null)[]) {
    const res = await fetch(`${endpoint}/submit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ answers }),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(body.error ?? 'Something went wrong. Try again.')
    }
    setResult((await res.json()) as TaskExamResult)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    router.refresh()
  }

  if (result) return <div className="mx-auto max-w-2xl"><ExamResult result={result} compact={compact} /></div>

  return (
    <ExamPlayer
      title={title}
      questions={questions}
      onFinish={submit}
      secondsLeft={secondsLeft}
      storageKey={storageKey}
      confirmText="One attempt: you can't change your answers after this."
    />
  )
}

/** Marks first, then the questions with the right answer and what was chosen. */
export function ExamResult({ result, compact = false }: { result: TaskExamResult; /** A small score row and one line per answer: for the crash course. */ compact?: boolean }) {
  const [all, setAll] = useState(false)
  const rows = result.review.map((q, i) => ({ ...q, n: i + 1, right: q.chosen === q.correctIndex }))
  const shown = all ? rows : rows.filter((r) => !r.right)
  const pct = result.total ? Math.round((result.score / result.total) * 100) : 0
  if (compact) return <CompactResult result={result} pct={pct} rows={rows} all={all} setAll={setAll} />
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-surface p-6 text-center">
        <p className="text-5xl font-bold tracking-tight">
          {pct}
          <span className="text-2xl text-muted-foreground">%</span>
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          {result.score} / {result.total} · {result.correct} right · {result.wrong} wrong · {result.unanswered} skipped
        </p>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="font-bold">{all ? 'All questions' : `Mistakes (${rows.length - rows.filter((r) => r.right).length})`}</h2>
        <button type="button" onClick={() => setAll((v) => !v)} className="text-sm font-semibold text-[#1b3380]">
          {all ? 'Show mistakes' : 'Show all'}
        </button>
      </div>

      {shown.length === 0 && <p className="rounded-2xl border border-border bg-surface p-5 text-center text-sm text-muted-foreground">No mistakes.</p>}

      <ol className="space-y-3">
        {shown.map((q) => (
          <li key={q.n} className="rounded-2xl border border-border bg-surface p-4">
            <p className="font-semibold leading-snug">
              <span className="mr-2 text-[#1b3380]">{q.n}.</span>
              {q.text}
            </p>
            <ul className="mt-3 space-y-1.5">
              {q.options.map((opt, oi) => {
                const isRight = oi === q.correctIndex
                const isWrongPick = oi === q.chosen && !isRight
                return (
                  <li
                    key={oi}
                    className={cn(
                      'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm',
                      isRight && 'bg-emerald-50 text-emerald-900',
                      isWrongPick && 'bg-red-50 text-red-900',
                      !isRight && !isWrongPick && 'text-muted-foreground',
                    )}
                  >
                    <span className="flex size-5 shrink-0 items-center justify-center text-xs font-bold">
                      {isRight ? <Check className="size-4" aria-label="Correct answer" /> : isWrongPick ? <X className="size-4" aria-label="Your answer" /> : LETTERS[oi]}
                    </span>
                    {opt}
                  </li>
                )
              })}
            </ul>
            {q.explanation && <p className="mt-2 rounded-lg bg-muted/60 p-3 text-sm">{q.explanation}</p>}
          </li>
        ))}
      </ol>
    </div>
  )
}

type ReviewRow = TaskExamResult['review'][number] & { n: number; right: boolean }

/** The short review: the score in one row, then each question with just your answer and the right one. */
function CompactResult({ result, pct, rows, all, setAll }: { result: TaskExamResult; pct: number; rows: ReviewRow[]; all: boolean; setAll: (f: (v: boolean) => boolean) => void }) {
  const wrong = rows.filter((r) => !r.right)
  const shown = all ? rows : wrong
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4 rounded-2xl border border-border bg-surface px-4 py-3">
        <p className="text-3xl leading-none font-bold tracking-tight tabular-nums">
          {pct}
          <span className="text-lg text-muted-foreground">%</span>
        </p>
        <div className="min-w-0 text-sm">
          <p className="font-semibold">
            {result.score} / {result.total}
          </p>
          <p className="text-xs text-muted-foreground">
            {result.correct} right · {result.wrong} wrong · {result.unanswered} skipped
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-muted-foreground">The questions were removed after the exam. Your score stays here.</p>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">{all ? `All ${rows.length} questions` : `Mistakes (${wrong.length})`}</h2>
            <button type="button" onClick={() => setAll((v) => !v)} className="text-sm font-semibold text-[#1b3380]">
              {all ? 'Show mistakes' : 'Show all'}
            </button>
          </div>
          {shown.length === 0 && <p className="rounded-2xl border border-border bg-surface px-4 py-3 text-center text-sm text-muted-foreground">No mistakes.</p>}
          <ol className="space-y-2">
            {shown.map((q) => (
              <li key={q.n} className="rounded-xl border border-border bg-surface px-3 py-2.5 text-[13px] leading-snug">
                <p className="font-semibold">
                  <span className="mr-1.5 text-[#1b3380]">{q.n}.</span>
                  {q.text}
                </p>
                {q.chosen !== null && !q.right && (
                  <p className="mt-1.5 flex items-start gap-1.5 rounded-md bg-red-50 px-2 py-1 text-red-900">
                    <X className="mt-0.5 size-3.5 shrink-0" aria-label="Your answer" />
                    {q.options[q.chosen]}
                  </p>
                )}
                {q.chosen === null && <p className="mt-1 text-xs font-semibold text-muted-foreground">Not answered</p>}
                <p className="mt-1 flex items-start gap-1.5 rounded-md bg-emerald-50 px-2 py-1 text-emerald-900">
                  <Check className="mt-0.5 size-3.5 shrink-0" aria-label="Correct answer" />
                  {q.options[q.correctIndex]}
                </p>
                {q.explanation && <p className="mt-1 text-xs text-muted-foreground">{q.explanation}</p>}
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}
