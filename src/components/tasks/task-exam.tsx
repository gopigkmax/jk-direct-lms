'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Clock, Loader2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ExamQuestionView, TaskExamResult } from '@/modules/tasks/application/use-cases'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

export function StartExam({ taskId, questionCount, minutes }: { taskId: string; questionCount: number; minutes: number }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function start() {
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/tasks/${taskId}/exam/start`, { method: 'POST' })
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

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/**
 * The timed paper. The clock comes from the server (it survives a reload) and the chosen answers
 * are kept in this browser, so a reload loses nothing. At zero the paper hands itself in.
 */
export function ExamRunner({ taskId, questions, secondsLeft }: { taskId: string; questions: ExamQuestionView[]; secondsLeft: number }) {
  const storeKey = `task-exam:${taskId}`
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null))
  const [left, setLeft] = useState(secondsLeft)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<TaskExamResult | null>(null)
  const sent = useRef(false)
  const router = useRouter()

  // Bring back answers chosen before a reload (after hydration, so the server and browser agree first).
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(storeKey) ?? 'null') as (number | null)[] | null
        if (Array.isArray(saved) && saved.length === questions.length) setAnswers(saved)
      } catch {
        /* nothing saved */
      }
    }, 0)
    return () => clearTimeout(t)
  }, [storeKey, questions.length])

  const choose = (qi: number, oi: number) =>
    setAnswers((a) => {
      const next = a.map((v, i) => (i === qi ? (v === oi ? null : oi) : v))
      localStorage.setItem(storeKey, JSON.stringify(next))
      return next
    })

  const submit = useCallback(async () => {
    if (sent.current) return
    sent.current = true
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/tasks/${taskId}/exam/submit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ answers }),
    })
    setBusy(false)
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      setError(body.error ?? 'Something went wrong. Try again.')
      sent.current = false
      setConfirming(false)
      return
    }
    localStorage.removeItem(storeKey)
    setResult((await res.json()) as TaskExamResult)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    router.refresh()
  }, [answers, taskId, storeKey, router])

  // The clock: counts to a fixed deadline (so a slow tab can't stretch it) and hands the paper in at zero.
  const submitRef = useRef(submit)
  useEffect(() => {
    submitRef.current = submit
  }, [submit])
  useEffect(() => {
    if (result) return
    const deadline = Date.now() + secondsLeft * 1000
    const tick = () => {
      const s = Math.max(0, Math.round((deadline - Date.now()) / 1000))
      setLeft(s)
      if (s === 0) void submitRef.current()
    }
    const t = setInterval(tick, 1000)
    const first = setTimeout(tick, 0)
    return () => {
      clearInterval(t)
      clearTimeout(first)
    }
  }, [secondsLeft, result])

  if (result) return <ExamResult result={result} />

  const answered = answers.filter((a) => a !== null).length
  const unanswered = questions.length - answered
  const low = left <= 60

  return (
    <div className="space-y-4">
      <div className="sticky top-[calc(var(--view-as-h,0px)+3.5rem)] z-10 flex items-center justify-between gap-3 rounded-2xl border border-border bg-white/95 p-3 backdrop-blur lg:top-[var(--view-as-h,0px)]">
        <span className="text-sm font-semibold">
          {answered}/{questions.length} answered
        </span>
        <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold tabular-nums', low ? 'bg-red-100 text-red-700' : 'bg-[#14153b] text-white')} aria-live={low ? 'polite' : 'off'}>
          <Clock className="size-4" aria-hidden />
          {clock(Math.max(0, left))}
        </span>
      </div>

      <ol className="space-y-3">
        {questions.map((q, qi) => (
          <li key={q.id} className="rounded-2xl border border-border bg-white p-4 sm:p-5">
            <p className="font-semibold leading-snug">
              <span className="mr-2 text-[#2757b8]">{qi + 1}.</span>
              {q.text}
            </p>
            <div className="mt-3 space-y-2" role="radiogroup" aria-label={`Question ${qi + 1}`}>
              {q.options.map((opt, oi) => {
                const chosen = answers[qi] === oi
                return (
                  <button
                    key={oi}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    onClick={() => choose(qi, oi)}
                    className={cn(
                      'flex min-h-11 w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-sm transition',
                      chosen ? 'border-[#14153b] bg-[#2757b8]/8' : 'border-border bg-white hover:border-[#14153b]/50',
                    )}
                  >
                    <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold', chosen ? 'bg-[#14153b] text-white' : 'bg-muted')}>{LETTERS[oi]}</span>
                    <span>{opt}</span>
                  </button>
                )
              })}
            </div>
          </li>
        ))}
      </ol>

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      {confirming ? (
        <div className="rounded-2xl border border-border bg-white p-5">
          <p className="font-semibold">Submit now?{unanswered > 0 ? ` ${unanswered} not answered.` : ''}</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={submit} disabled={busy} className="pill-btn pill-btn-yellow h-11 justify-center disabled:opacity-60">
              {busy ? 'Submitting…' : 'Yes, submit'}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="inline-flex h-11 items-center justify-center rounded-full border border-border px-4 text-sm font-semibold">
              Keep going
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="pill-btn h-12 w-full justify-center text-base">
          Submit exam
        </button>
      )}
    </div>
  )
}

/** Marks first, then the questions with the right answer and what was chosen. */
export function ExamResult({ result }: { result: TaskExamResult }) {
  const [all, setAll] = useState(false)
  const rows = result.review.map((q, i) => ({ ...q, n: i + 1, right: q.chosen === q.correctIndex }))
  const shown = all ? rows : rows.filter((r) => !r.right)
  const pct = result.total ? Math.round((result.score / result.total) * 100) : 0
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-white p-6 text-center">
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
        <button type="button" onClick={() => setAll((v) => !v)} className="text-sm font-semibold text-[#2757b8]">
          {all ? 'Show mistakes' : 'Show all'}
        </button>
      </div>

      {shown.length === 0 && <p className="rounded-2xl border border-border bg-white p-5 text-center text-sm text-muted-foreground">No mistakes.</p>}

      <ol className="space-y-3">
        {shown.map((q) => (
          <li key={q.n} className="rounded-2xl border border-border bg-white p-4">
            <p className="font-semibold leading-snug">
              <span className="mr-2 text-[#2757b8]">{q.n}.</span>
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
