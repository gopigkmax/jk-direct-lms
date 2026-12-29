'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Loader2, X } from 'lucide-react'
import { ExamPlayer } from '@/components/exam-player/exam-player'
import { ExamReview } from '@/components/advanced-topics/review'
import { cn } from '@/lib/utils'
import { QuestionLanguageToggle, inLanguage, useStudyLanguage } from '@/components/study-language'
import type { ExamQuestionView, TaskExamResult } from '@/modules/tasks/application/use-cases'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

/** `endpoint` is the exam's API base: `/api/tasks/<id>/exam` (weekly) or a monthly exam's. */
export function StartExam({ endpoint, questionCount, minutes, pauses = false }: { endpoint: string; questionCount: number; minutes: number; /** The clock stops while the student is away from the exam. */ pauses?: boolean }) {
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
      <div className="mx-auto grid max-w-sm grid-cols-2 gap-3">
        {[
          { value: questionCount, label: 'questions' },
          { value: minutes, label: 'minutes' },
        ].map((x) => (
          <div key={x.label} className="rounded-2xl bg-muted/60 p-4">
            <p className="text-4xl font-extrabold tabular-nums">{x.value}</p>
            <p className="text-sm font-bold text-muted-foreground">{x.label}</p>
          </div>
        ))}
      </div>
      <ol className="mx-auto mt-4 max-w-sm space-y-2 text-left text-sm font-semibold">
        {[pauses ? 'Only your first attempt counts for marks.' : 'You can write this exam only once.', pauses ? 'The timer runs only while the exam is on your screen.' : 'The timer starts when you press Start.', 'Tap an option to choose it. Tap again to clear.', 'When the time ends, it is handed in by itself.'].map((t, i) => (
          <li key={t} className="flex items-center gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#1e3a8a] text-xs font-bold text-white">{i + 1}</span>
            {t}
          </li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      )}
      <button type="button" onClick={start} disabled={busy} className="pill-btn pill-btn-yellow mt-5 h-14 w-full max-w-sm justify-center text-lg disabled:opacity-60">
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Start exam
      </button>
    </div>
  )
}

/**
 * A timed exam (weekly or monthly) in the app's exam screen. The clock comes from the server (it survives a reload)
 * and the chosen answers are kept in this browser, so a reload loses nothing. At zero it hands itself in.
 */
export function ExamRunner({ endpoint, storageKey, title, questions, secondsLeft, compact = false, back }: { compact?: boolean; /** Where the full-screen marks lead back to. */ back?: { href: string; label: string }; endpoint: string; /** Where this browser keeps the chosen answers. */ storageKey: string; title: string; questions: ExamQuestionView[]; secondsLeft: number }) {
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

  if (result) return <div className={cn('mx-auto', compact ? 'max-w-5xl' : 'max-w-2xl')}><ExamResult result={result} compact={compact} title={title} back={back} /></div>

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
export function ExamResult({ result, compact = false, title = 'Your result', back }: { back?: { href: string; label: string }; result: TaskExamResult; /** The full-screen mark screen of Advanced Topics. */ compact?: boolean; title?: string }) {
  const [all, setAll] = useState(false)
  const [language] = useStudyLanguage()
  const rows = result.review.map((q, i) => ({ ...inLanguage(q, language), n: i + 1, right: q.chosen === q.correctIndex }))
  const shown = all ? rows : rows.filter((r) => !r.right)
  const pct = result.total ? Math.round((result.score / result.total) * 100) : 0
  if (compact) return <ExamReview result={result} title={title} back={back} />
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">{all ? 'All questions' : `Mistakes (${rows.length - rows.filter((r) => r.right).length})`}</h2>
        <span className="flex items-center gap-3">
          <button type="button" onClick={() => setAll((v) => !v)} className="text-sm font-semibold text-[#1b3380]">
            {all ? 'Show mistakes' : 'Show all'}
          </button>
          <QuestionLanguageToggle hasMl={result.review.some((q) => q.ml)} compact />
        </span>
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
