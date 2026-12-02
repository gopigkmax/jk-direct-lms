'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Clock, Loader2, Star } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * The app's one exam screen, used by the Smart Topics daily quick check, the Smart Topics exams and the
 * weekly exam: one question at a time, a "Mark for review" star, a clock, and an Answer status board of
 * numbered circles (green answered, red seen but not answered, yellow marked for review, dark = the one
 * on screen, white = not seen yet). Skip / Previous / Next / Finish along the bottom.
 *
 * The player only collects answers; `onFinish` sends them (and shows the result). With `secondsLeft` the
 * clock counts down and hands the paper in at zero; without it the clock just shows the time taken.
 */

export interface PlayerQuestion {
  id: string
  text: string
  options: string[]
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
const PER_PAGE = 36

type Mark = 'current' | 'answered' | 'review' | 'skipped' | 'fresh'

const MARK_STYLE: Record<Mark, string> = {
  current: 'bg-[#5f6178] text-white ring-[#5f6178]',
  answered: 'bg-[#4cbb5f] text-white ring-[#4cbb5f]',
  review: 'bg-[#f2c94c] text-[#14153b] ring-[#f2c94c]',
  skipped: 'bg-[#e0453a] text-white ring-[#e0453a]',
  fresh: 'bg-white text-[#14153b] ring-[#4cbb5f]/60',
}

const LEGEND: { mark: Mark; label: string }[] = [
  { mark: 'answered', label: 'Answered' },
  { mark: 'skipped', label: 'Not answered' },
  { mark: 'review', label: 'For review' },
  { mark: 'fresh', label: 'Not seen' },
]

function hms(total: number) {
  const s = Math.max(0, Math.round(total))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(h)}:${pad(m)}:${pad(s % 60)}`
}

interface Saved {
  answers: (number | null)[]
  review: boolean[]
  seen: boolean[]
}

export function ExamPlayer({
  title,
  questions,
  onFinish,
  secondsLeft,
  storageKey,
  requireAll = false,
  note,
  finishLabel = 'Finish',
  confirmText,
}: {
  title: string
  questions: PlayerQuestion[]
  /** Sends the answers (index per question, null = not answered). Throw an Error to show its message. */
  onFinish: (answers: (number | null)[]) => Promise<void>
  /** Count down from this and hand in at zero. Omit to show the time taken instead. */
  secondsLeft?: number
  /** Keep answers in this browser under this key, so a reload loses nothing. */
  storageKey?: string
  /** Every question must be answered before Finish works (the daily quick check). */
  requireAll?: boolean
  note?: React.ReactNode
  finishLabel?: string
  /** Extra line in the Finish confirmation, e.g. "You only get one attempt." */
  confirmText?: string
}) {
  const n = questions.length
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null))
  const [review, setReview] = useState<boolean[]>(() => questions.map(() => false))
  const [seen, setSeen] = useState<boolean[]>(() => questions.map((_, i) => i === 0))
  const [at, setAt] = useState(0)
  const [page, setPage] = useState(0)
  const [clock, setClock] = useState(secondsLeft ?? 0)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sent = useRef(false)
  /** Saving starts only once the saved answers were read back, or the first render's blanks would overwrite them. */
  const restored = useRef(false)
  /** The clock hands the paper in by itself once; after a failure, Finish is the student's to press. */
  const autoSent = useRef(false)

  // Bring back what was chosen before a reload (after hydration, so server and browser agree first).
  useEffect(() => {
    if (!storageKey) return
    const t = setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Saved | (number | null)[] | null
        const s: Saved | null = Array.isArray(saved) ? { answers: saved, review: questions.map(() => false), seen: saved.map((a) => a !== null) } : saved
        if (s && s.answers?.length === n) {
          setAnswers(s.answers)
          if (s.review?.length === n) setReview(s.review)
          if (s.seen?.length === n) setSeen(s.seen.map((v, i) => v || i === 0))
        }
      } catch {
        /* nothing saved */
      }
      restored.current = true
    }, 0)
    return () => clearTimeout(t)
  }, [storageKey, n, questions])

  useEffect(() => {
    if (storageKey && restored.current) localStorage.setItem(storageKey, JSON.stringify({ answers, review, seen } satisfies Saved))
  }, [storageKey, answers, review, seen])

  const go = useCallback(
    (i: number) => {
      const to = Math.max(0, Math.min(n - 1, i))
      setAt(to)
      setPage(Math.floor(to / PER_PAGE))
      setSeen((s) => (s[to] ? s : s.map((v, k) => v || k === to)))
    },
    [n],
  )

  const finish = useCallback(async () => {
    if (sent.current) return
    sent.current = true
    setBusy(true)
    setError(null)
    try {
      await onFinish(answers)
      if (storageKey) localStorage.removeItem(storageKey)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
      sent.current = false
      setConfirming(false)
    } finally {
      setBusy(false)
    }
  }, [answers, onFinish, storageKey])

  // The clock: a fixed deadline (a slow tab can't stretch it), or plain time taken.
  const finishRef = useRef(finish)
  useEffect(() => {
    finishRef.current = finish
  }, [finish])
  useEffect(() => {
    const started = Date.now()
    const tick = () => {
      if (secondsLeft === undefined) return setClock(Math.round((Date.now() - started) / 1000))
      const s = Math.max(0, secondsLeft - Math.round((Date.now() - started) / 1000))
      setClock(s)
      if (s === 0 && !autoSent.current) {
        autoSent.current = true
        void finishRef.current()
      }
    }
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [secondsLeft])

  const answered = answers.filter((a) => a !== null).length
  const unanswered = n - answered
  const marked = review.filter(Boolean).length
  const pages = Math.max(1, Math.ceil(n / PER_PAGE))
  const q = questions[at]
  const low = secondsLeft !== undefined && clock <= 60

  const markOf = useMemo(
    () => (i: number): Mark => (i === at ? 'current' : review[i] ? 'review' : answers[i] !== null ? 'answered' : seen[i] ? 'skipped' : 'fresh'),
    [at, review, answers, seen],
  )

  if (!q) return null

  const choose = (oi: number) => setAnswers((a) => a.map((v, i) => (i === at ? (v === oi ? null : oi) : v)))
  const toggleReview = () => setReview((r) => r.map((v, i) => (i === at ? !v : v)))
  const blocked = requireAll && unanswered > 0

  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_#e6e8f0,0_12px_30px_-22px_rgba(20,21,59,.45)]">
      {/* Title, review star and clock */}
      <div className="flex flex-wrap items-center gap-3 border-t-4 border-[#4cbb9b] px-4 py-3 sm:px-6 sm:py-4">
        <h2 className="min-w-0 flex-1 text-base font-extrabold tracking-tight uppercase sm:text-lg">{title}</h2>
        <button
          type="button"
          onClick={toggleReview}
          aria-pressed={review[at]}
          className={cn('inline-flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold transition', review[at] ? 'bg-[#f2c94c]/25 text-[#7a5a00]' : 'text-[#5f6178] hover:bg-muted')}
        >
          <span className={cn('flex size-5 items-center justify-center rounded', review[at] ? 'bg-[#f2c94c]' : 'bg-[#c9cdd6]')}>
            <Star className={cn('size-3.5', review[at] ? 'fill-white text-white' : 'fill-white text-white')} aria-hidden />
          </span>
          Mark for review
        </button>
        <span
          className={cn('inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-base font-bold tabular-nums text-white', low ? 'bg-[#e0453a]' : 'bg-[#4f7fb8]')}
          aria-label={secondsLeft === undefined ? 'Time taken' : 'Time left'}
          aria-live={low ? 'polite' : 'off'}
        >
          <Clock className="size-4" aria-hidden />
          {hms(clock)}
        </span>
      </div>

      {note && <div className="px-4 pb-2 text-xs text-muted-foreground sm:px-6">{note}</div>}

      {/* The question and the status board */}
      <div className="mx-3 rounded-xl border border-[#e3e5ee] bg-[#f4f5f7] p-3 sm:mx-6 sm:p-4">
        <div className="grid gap-4 lg:grid-cols-[1fr_17.5rem]">
          <div className="min-w-0 px-1 py-2">
            <p className="text-[15px] leading-relaxed font-medium">
              <span className="mr-1 font-bold">{at + 1} .</span> {q.text}
            </p>
            <div className="mt-4 space-y-1.5" role="radiogroup" aria-label={`Question ${at + 1}`}>
              {q.options.map((opt, oi) => {
                const chosen = answers[at] === oi
                return (
                  <button
                    key={oi}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    onClick={() => choose(oi)}
                    className={cn('flex min-h-10 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-[15px] transition', chosen ? 'bg-[#4cbb9b]/12' : 'hover:bg-white')}
                  >
                    <span className={cn('flex size-[18px] shrink-0 items-center justify-center rounded-full border-2', chosen ? 'border-[#2aa58a] bg-[#2aa58a]' : 'border-[#2aa58a] bg-white')} aria-hidden>
                      {chosen && <span className="size-1.5 rounded-full bg-white" />}
                    </span>
                    <span>
                      <b className="mr-1">{LETTERS[oi]}.</b>
                      {opt}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <aside className="rounded-xl bg-white p-4 shadow-[0_2px_10px_-6px_rgba(20,21,59,.3)]" aria-label="Answer status">
            <p className="mb-3 text-sm font-extrabold tracking-wide uppercase">Answer status</p>
            <div className="grid grid-cols-6 gap-2">
              {questions.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((qq, k) => {
                const i = page * PER_PAGE + k
                const m = markOf(i)
                return (
                  <button
                    key={qq.id}
                    type="button"
                    onClick={() => go(i)}
                    aria-label={`Question ${i + 1}: ${m === 'current' ? 'on screen' : LEGEND.find((l) => l.mark === m)?.label}`}
                    aria-current={i === at ? 'true' : undefined}
                    className={cn('flex aspect-square w-full max-w-9 items-center justify-center justify-self-center rounded-full text-[11px] font-bold ring-[1.5px] transition hover:scale-105', MARK_STYLE[m])}
                  >
                    {i + 1}
                  </button>
                )
              })}
            </div>
            {pages > 1 && (
              <div className="mt-3 flex justify-center gap-1">
                {Array.from({ length: pages }, (_, p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p)}
                    className={cn('h-8 min-w-8 rounded px-2 text-xs font-bold', p === page ? 'bg-[#4cbb5f] text-white' : 'bg-[#e8eaf0] text-[#2757b8]')}
                  >
                    {p + 1}
                  </button>
                ))}
              </div>
            )}
            <ul className="mt-4 grid grid-cols-2 gap-x-2 gap-y-1.5 text-[11px] text-muted-foreground">
              {LEGEND.map((l) => (
                <li key={l.mark} className="flex items-center gap-1.5">
                  <span className={cn('size-3 rounded-full ring-[1.5px]', MARK_STYLE[l.mark])} aria-hidden />
                  {l.label}
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>

      {error && (
        <p role="alert" className="mx-4 mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:mx-6">
          {error}
        </p>
      )}

      {/* Finish confirmation */}
      {confirming && (
        <div className="mx-4 mt-3 rounded-xl border border-border p-4 sm:mx-6">
          <p className="font-semibold">
            Finish now?
            {unanswered > 0 ? ` ${unanswered} not answered.` : ''}
            {marked > 0 ? ` ${marked} marked for review.` : ''}
          </p>
          {confirmText && <p className="mt-1 text-sm text-muted-foreground">{confirmText}</p>}
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={finish} disabled={busy} className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#e0453a] px-5 text-sm font-bold text-white disabled:opacity-60">
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {busy ? 'Sending…' : 'Yes, finish'}
            </button>
            <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="inline-flex h-10 items-center justify-center rounded-full border border-border px-5 text-sm font-semibold">
              Keep going
            </button>
          </div>
        </div>
      )}

      {/* Bottom bar */}
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-6">
        <p className="text-base font-extrabold">
          Answered : <span className="tabular-nums">{answered}</span>
          <span className="font-semibold text-muted-foreground"> / {n}</span>
        </p>
        <div className="grid grid-cols-4 gap-2 sm:ml-auto sm:flex sm:gap-3">
          <button type="button" onClick={() => go(at + 1)} disabled={at >= n - 1} className="h-10 rounded-full bg-[#2bb5a0] px-4 text-xs font-bold text-white uppercase transition hover:brightness-95 disabled:opacity-40 sm:min-w-24">
            Skip
          </button>
          <button type="button" onClick={() => go(at - 1)} disabled={at === 0} className="inline-flex h-10 items-center justify-center gap-0.5 rounded-full bg-[#3b8fd9] px-3 text-xs font-bold text-white uppercase transition hover:brightness-95 disabled:opacity-40 sm:min-w-28">
            <ChevronLeft className="size-3.5 sm:hidden" aria-hidden />
            <span className="hidden sm:inline">Previous</span>
            <span className="sm:hidden">Prev</span>
          </button>
          <button type="button" onClick={() => go(at + 1)} disabled={at >= n - 1} className="inline-flex h-10 items-center justify-center gap-0.5 rounded-full bg-[#34c26b] px-4 text-xs font-bold text-white uppercase transition hover:brightness-95 disabled:opacity-40 sm:min-w-24">
            Next
            <ChevronRight className="size-3.5 sm:hidden" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={busy || blocked}
            title={blocked ? `Answer all ${n} to finish` : undefined}
            className="h-10 rounded-full bg-[#e0453a] px-4 text-xs font-bold text-white uppercase transition hover:brightness-95 disabled:opacity-40 sm:min-w-24"
          >
            {finishLabel}
          </button>
        </div>
      </div>
      {blocked && <p className="-mt-2 px-4 pb-3 text-xs text-muted-foreground sm:px-6 sm:text-right">Answer all {n} questions to finish.</p>}
    </div>
  )
}
