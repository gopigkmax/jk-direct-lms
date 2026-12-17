'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, Flag, LayoutGrid, Loader2, TriangleAlert } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { inLanguage, QuestionLanguageToggle, useStudyLanguage } from '@/components/study-language'
import type { MlText } from '@/modules/mentorship/domain/bilingual'

/**
 * The app's one exam screen, used by the Smart Topics daily quick check, the Smart Topics exams and the
 * weekly exam. One question at a time, with the question palette always on the same screen:
 *
 * - Phones and tablets (below lg): a navy bar with the clock, then a strip of numbered squares that
 *   follows the question on screen ("All" opens every number as a grid), then the question, then
 *   Previous / Flag / Next along the bottom.
 * - Desktop (lg+): also the whole screen. A navy bar with the clock on top, the question in the middle with
 *   Flag above it and Previous / Next under it, and every question number in a box of the same height.
 *
 * Palette colours: blue answered, gold flagged for review, rose seen but not answered, grey not seen yet,
 * navy with a gold edge = the one on screen.
 *
 * The player only collects answers; `onFinish` sends them (and shows the result). With `secondsLeft` the
 * clock counts down and hands the paper in at zero; without it the clock just shows the time taken.
 * With `pauseWhenHidden` the countdown runs only while the page is on screen (the mega exams), and
 * `onActiveSeconds` reports the seconds that ran, so the server's clock pauses too.
 */

export interface PlayerQuestion {
  id: string
  text: string
  options: string[]
  /** The same question in Malayalam, options in the same order: gives the screen a language toggle. */
  ml?: MlText
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

type Mark = 'current' | 'answered' | 'review' | 'skipped' | 'fresh'

const MARK_STYLE: Record<Mark, string> = {
  current: 'border-[#1e3a8a] bg-[#1e3a8a] text-white',
  answered: 'border-[#1e3a8a] bg-[#1e3a8a] text-white',
  review: 'border-butter bg-butter text-fg',
  skipped: 'border-blush bg-blush text-fg',
  fresh: 'border-canvas bg-canvas text-fg-2',
}

const LEGEND: { mark: Exclude<Mark, 'current'>; label: string }[] = [
  { mark: 'answered', label: 'Answered' },
  { mark: 'review', label: 'Flagged' },
  { mark: 'skipped', label: 'Skipped' },
  { mark: 'fresh', label: 'Not seen' },
]

/** 41:08, or 1:05:12 once there is an hour. */
function clockText(total: number) {
  const s = Math.max(0, Math.round(total))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`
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
  oldStorageKey,
  requireAll = false,
  note,
  finishLabel = 'Finish',
  confirmText,
  pauseWhenHidden = false,
  onActiveSeconds,
  onAnswers,
}: {
  title: string
  questions: PlayerQuestion[]
  /** Sends the answers (index per question, null = not answered). Throw an Error to show its message. */
  onFinish: (answers: (number | null)[]) => Promise<void>
  /** Count down from this and hand in at zero. Omit to show the time taken instead. */
  secondsLeft?: number
  /** Keep answers in this browser under this key, so a reload loses nothing. */
  storageKey?: string
  /** A name the answers were kept under before: taken over once, then removed. */
  oldStorageKey?: string
  /** Every question must be answered before Finish works (the daily quick check). */
  requireAll?: boolean
  note?: React.ReactNode
  finishLabel?: string
  /** Extra line in the Finish confirmation, e.g. "You only get one attempt." */
  confirmText?: string
  /** The countdown stops while the page is hidden or closed, and goes on when the student comes back. */
  pauseWhenHidden?: boolean
  /** Seconds the clock ran since the last report (about every 15 s, and when the page is hidden). */
  onActiveSeconds?: (seconds: number) => void
  /** Each time the chosen answers change (to keep them on the server). Keep it stable (useCallback). */
  onAnswers?: (answers: (number | null)[]) => void
}) {
  const n = questions.length
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null))
  const [review, setReview] = useState<boolean[]>(() => questions.map(() => false))
  const [seen, setSeen] = useState<boolean[]>(() => questions.map((_, i) => i === 0))
  const [at, setAt] = useState(0)
  const [gridOpen, setGridOpen] = useState(false)
  const [clock, setClock] = useState(secondsLeft ?? 0)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sent = useRef(false)
  /** Saving starts only once the saved answers were read back, or the first render's blanks would overwrite them. */
  const restored = useRef(false)
  /** The clock hands the paper in by itself once; after a failure, Finish is the student's to press. */
  const autoSent = useRef(false)
  const strip = useRef<HTMLDivElement>(null)

  // Bring back what was chosen before a reload (after hydration, so server and browser agree first).
  useEffect(() => {
    if (!storageKey) return
    const t = setTimeout(() => {
      try {
        const old = oldStorageKey ? localStorage.getItem(oldStorageKey) : null
        const saved = JSON.parse(localStorage.getItem(storageKey) ?? old ?? 'null') as Saved | (number | null)[] | null
        if (oldStorageKey) localStorage.removeItem(oldStorageKey)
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
  }, [storageKey, oldStorageKey, n, questions])

  useEffect(() => {
    if (storageKey && restored.current) localStorage.setItem(storageKey, JSON.stringify({ answers, review, seen } satisfies Saved))
  }, [storageKey, answers, review, seen])

  useEffect(() => {
    if (answers.some((a) => a !== null)) onAnswers?.(answers)
  }, [answers, onAnswers])

  // Keep the number on screen in the middle of the phone strip.
  useEffect(() => {
    const box = strip.current
    const cell = box?.querySelector<HTMLElement>(`[data-q="${at}"]`)
    if (box && cell) box.scrollTo({ left: cell.offsetLeft - box.clientWidth / 2 + cell.clientWidth / 2, behavior: 'smooth' })
  }, [at])

  const go = useCallback(
    (i: number) => {
      const to = Math.max(0, Math.min(n - 1, i))
      setAt(to)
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
  const reportRef = useRef(onActiveSeconds)
  useEffect(() => {
    reportRef.current = onActiveSeconds
  }, [onActiveSeconds])
  useEffect(() => {
    // Time counts only while the page is on screen when the exam pauses: `ran` is the seconds counted so far.
    let last = Date.now()
    let ran = 0
    let unreported = 0
    const onScreen = () => !pauseWhenHidden || document.visibilityState === 'visible'
    // A sleeping device can stop the page without saying it was hidden: a paused exam never counts such a gap.
    const since = (now: number) => (pauseWhenHidden ? Math.min(5, (now - last) / 1000) : (now - last) / 1000)
    const count = () => {
      const now = Date.now()
      if (onScreen()) {
        const gone = since(now)
        ran += gone
        unreported += gone
      }
      last = now
    }
    const report = () => {
      const whole = Math.floor(unreported)
      if (whole > 0 && reportRef.current) {
        unreported -= whole
        reportRef.current(whole)
      }
    }
    const tick = () => {
      count()
      if (secondsLeft === undefined) return setClock(Math.round(ran))
      const s = Math.max(0, secondsLeft - Math.round(ran))
      setClock(s)
      if (s === 0 && !autoSent.current) {
        autoSent.current = true
        void finishRef.current()
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        // It was on screen until now: count up to here, report, then stop counting.
        const now = Date.now()
        const gone = since(now)
        ran += gone
        unreported += gone
        last = now
        report()
      } else last = Date.now()
    }
    const t = setInterval(tick, 1000)
    const r = setInterval(report, 15_000)
    if (pauseWhenHidden) document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(t)
      clearInterval(r)
      if (pauseWhenHidden) document.removeEventListener('visibilitychange', onVisibility)
      count()
      report()
    }
  }, [secondsLeft, pauseWhenHidden])

  /** What a question's square shows, ignoring which one is on screen. */
  const baseMark = useCallback((i: number): Exclude<Mark, 'current'> => (review[i] ? 'review' : answers[i] !== null ? 'answered' : seen[i] && i !== at ? 'skipped' : 'fresh'), [review, answers, seen, at])
  const markOf = useCallback((i: number): Mark => (i === at ? 'current' : baseMark(i)), [at, baseMark])

  const counts = useMemo(() => {
    const c: Record<Exclude<Mark, 'current'>, number> = { answered: 0, review: 0, skipped: 0, fresh: 0 }
    for (let i = 0; i < n; i++) c[baseMark(i)]++
    return c
  }, [n, baseMark])

  const answered = answers.filter((a) => a !== null).length
  const unanswered = n - answered
  const marked = review.filter(Boolean).length
  const [language] = useStudyLanguage()
  const router = useRouter()
  const bilingual = questions.some((x) => x.ml)
  const q = questions[at] && inLanguage(questions[at], language)
  const inMl = language === 'ml' && Boolean(q?.ml)
  const countdown = secondsLeft !== undefined
  const low = countdown && clock <= 60
  const last = at >= n - 1

  if (!q) return null

  const choose = (oi: number) => setAnswers((a) => a.map((v, i) => (i === at ? (v === oi ? null : oi) : v)))
  const toggleReview = () => setReview((r) => r.map((v, i) => (i === at ? !v : v)))
  const blocked = requireAll && unanswered > 0
  const askFinish = () => {
    if (!blocked) setConfirming(true)
  }

  const clockPill = (size: 'sm' | 'lg') => (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold tabular-nums',
        size === 'sm' ? 'h-10 px-3 text-[15px]' : 'h-11 px-3.5 text-base',
        low ? 'bg-[#E2526C] text-white' : 'bg-butter text-fg',
      )}
      aria-label={countdown ? 'Time left' : 'Time taken'}
      aria-live={low ? 'polite' : 'off'}
    >
      <Clock className="size-4" aria-hidden />
      {clockText(clock)}
    </span>
  )

  const cell = (i: number, size: string) => {
    const m = markOf(i)
    return (
      <button
        key={questions[i].id}
        type="button"
        data-q={i}
        onClick={() => go(i)}
        aria-label={`Question ${i + 1}: ${m === 'current' ? 'on screen' : LEGEND.find((l) => l.mark === m)?.label}`}
        aria-current={i === at ? 'true' : undefined}
        className={cn('flex items-center justify-center border-2 p-0 font-semibold tabular-nums transition hover:brightness-95', size, MARK_STYLE[m])}
      >
        {i + 1}
      </button>
    )
  }

  const options = (cols: string, big: boolean) => (
    <div className={cn('grid gap-2', cols)} role="radiogroup" aria-label={`Question ${at + 1}`}>
      {q.options.map((opt, oi) => {
        const chosen = answers[at] === oi
        return (
          <button
            key={oi}
            type="button"
            role="radio"
            aria-checked={chosen}
            onClick={() => choose(oi)}
            className={cn(
              'flex w-full items-center gap-3 rounded-2xl border-2 px-3 py-2 text-left font-medium text-fg transition',
              big ? 'min-h-20 gap-3.5 rounded-3xl px-4 py-3 text-lg' : 'min-h-14 text-[15px] leading-snug sm:text-base',
              chosen ? 'border-[#1e3a8a] bg-[#e8eefc] font-bold ring-2 ring-[#1e3a8a]' : 'border-border bg-surface shadow-soft hover:border-[#1e3a8a]/50',
            )}
          >
            <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold', chosen ? 'bg-[#1e3a8a] text-white' : 'bg-canvas text-fg-2')} aria-hidden>
              {LETTERS[oi]}
            </span>
            <span className={cn('min-w-0 flex-1 [overflow-wrap:anywhere]', inMl && 'ml')}>{opt}</span>
            {chosen && <CheckCircle2 className="size-6 shrink-0 text-[#1e3a8a]" aria-hidden />}
          </button>
        )
      })}
    </div>
  )

  const flagButton = (className: string) => (
    <button
      type="button"
      onClick={toggleReview}
      aria-pressed={review[at]}
      title="Mark for review"
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-full border-[1.5px] text-sm font-semibold transition',
        review[at] ? 'border-butter bg-butter text-fg' : 'border-border bg-surface text-fg-2 hover:bg-canvas',
        className,
      )}
    >
      <Flag className={cn('size-4', review[at] && 'fill-[#f2b705]')} aria-hidden />
      {review[at] ? 'Flagged' : 'Flag'}
    </button>
  )

  const nextButton = (className: string) =>
    last ? (
      <button type="button" onClick={askFinish} disabled={busy || blocked} className={cn('rounded-full bg-[#1e3a8a] font-semibold text-white transition hover:brightness-110 disabled:opacity-40', className)}>
        {finishLabel}
      </button>
    ) : (
      <button type="button" onClick={() => go(at + 1)} className={cn('inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1e3a8a] font-semibold text-white transition hover:opacity-90', className)}>
        Next
        <ChevronRight className="size-4" aria-hidden />
      </button>
    )

  const legend = (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs font-bold text-[#5d6180]">
      {LEGEND.map((l) => (
        <li key={l.mark} className="flex items-center gap-1.5">
          <span className={cn('size-3 rounded border-2', MARK_STYLE[l.mark])} aria-hidden />
          {l.label} <span className="tabular-nums text-[#14153b]">{counts[l.mark]}</span>
        </li>
      ))}
    </ul>
  )

  const alerts = (
    <>
      {error && (
        <p role="alert" className="rounded-xl bg-[#FCEBEE] px-3.5 py-2.5 text-sm font-semibold text-[#9e2f45]">
          {error}
        </p>
      )}
      {blocked && <p className="text-xs font-semibold text-[#5d6180]">Answer all {n} questions to finish.</p>}
    </>
  )

  return (
    <div className="text-fg">
      {/* ── Phones and tablets: the exam takes the whole screen (question, options, Previous / Flag / Next together) ── */}
      <div className="fixed inset-0 z-[60] flex flex-col bg-canvas lg:hidden">
        <div className="flex shrink-0 items-center gap-2 bg-[#1e3a8a] px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2.5 text-white">
          <button type="button" onClick={() => router.back()} aria-label="Leave the exam (your answers are kept)" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10">
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] leading-tight font-bold opacity-70">{answered} answered</p>
            <p className="text-base leading-tight font-bold whitespace-nowrap tabular-nums">
              <span className="sr-only">Question </span>
              {at + 1} <span className="font-semibold opacity-70">/ {n}</span>
            </p>
          </div>
          <QuestionLanguageToggle hasMl={bilingual} dark compact />
          {clockPill('sm')}
        </div>

        <div className="h-1.5 shrink-0 bg-border" aria-hidden>
          <div className="h-full bg-[#f2b705] transition-all" style={{ width: `${Math.round((answered / n) * 100)}%` }} />
        </div>

        <section aria-label="Question palette" className="shrink-0 border-b border-[#E3E6F3] bg-surface py-2">
          <div className="flex items-center gap-2 pr-3">
            <div ref={strip} className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-3 [scrollbar-width:none]">
              {questions.map((_, i) => cell(i, 'size-10 shrink-0 rounded-xl text-sm'))}
            </div>
            <button
              type="button"
              onClick={() => setGridOpen((v) => !v)}
              aria-expanded={gridOpen}
              aria-label={gridOpen ? 'Hide all questions' : `Show all ${n} questions`}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#C9D0EE] bg-[#EEF0F8] text-[#3c4a9e]"
            >
              <LayoutGrid className="size-4" aria-hidden />
            </button>
            <button type="button" onClick={askFinish} disabled={busy || blocked} className="h-10 shrink-0 rounded-xl bg-[#1e3a8a] px-3.5 text-sm font-semibold text-white disabled:opacity-40">
              {finishLabel}
            </button>
          </div>
        </section>

        <div className="relative min-h-0 flex-1">
          <div className="absolute inset-0 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
            <div className="rounded-3xl bg-surface p-4 shadow-soft">
              <p className="mb-1 text-xs font-extrabold text-[#1e3a8a]">Question {at + 1}</p>
              <h3 lang={inMl ? 'ml' : 'en'} className={cn('text-[17px] leading-relaxed font-bold whitespace-pre-line [overflow-wrap:anywhere]', inMl && 'ml')}>{q.text}</h3>
            </div>
            {options('', false)}
            {alerts}
          </div>
          {gridOpen && (
            <div className="absolute inset-0 space-y-3 overflow-y-auto overscroll-contain bg-canvas px-4 py-4">
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
                {questions.map((_, i) => (
                  <span key={questions[i].id} className="contents" onClickCapture={() => setGridOpen(false)}>
                    {cell(i, 'h-11 rounded-xl text-sm')}
                  </span>
                ))}
              </div>
              {legend}
            </div>
          )}
        </div>

        <div className="grid shrink-0 grid-cols-[3rem_minmax(0,1fr)_minmax(0,1.6fr)] gap-2.5 border-t border-[#E3E6F3] bg-surface px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => go(at - 1)}
            disabled={at === 0}
            aria-label="Previous question"
            className="flex h-12 items-center justify-center rounded-xl border-[1.5px] border-[#D7DBEE] bg-surface text-[#14153b] disabled:opacity-40"
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          {flagButton('h-12')}
          {nextButton('h-12 text-[15px]')}
        </div>
      </div>

      {/* ── Desktop: the whole screen too: question in the middle, every number on the right ── */}
      <div className="fixed inset-0 z-[60] hidden flex-col bg-canvas lg:flex">
        <header className="flex shrink-0 items-center gap-3 bg-[#1e3a8a] px-5 py-3 text-white">
          <button type="button" onClick={() => router.back()} aria-label="Leave the exam (your answers are kept)" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20">
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base leading-tight font-bold">{title}</p>
            <p className="text-xs font-semibold opacity-70">
              {answered} of {n} answered
            </p>
          </div>
          <QuestionLanguageToggle hasMl={bilingual} dark />
          {clockPill('lg')}
        </header>
        <div className="h-1 shrink-0 bg-border" aria-hidden>
          <div className="h-full bg-[#f2b705] transition-all" style={{ width: `${Math.round((answered / n) * 100)}%` }} />
        </div>

        {/* Two boxes of the same height, lined up with each other and with the bar above. */}
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_21rem] gap-4 px-5 py-4">
          <main className="flex min-h-0 flex-col overflow-hidden rounded-3xl bg-surface shadow-soft">
            <div className="flex shrink-0 items-center justify-between border-b border-border px-8 py-3">
              <p className="text-sm font-bold text-[#3c4a9e]">
                Question {at + 1} of {n}
              </p>
              {flagButton('h-10 px-4')}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-8 py-6">
              <div className="space-y-6">
                <h3 lang={inMl ? 'ml' : 'en'} className={cn('text-[22px] leading-relaxed font-bold whitespace-pre-line', inMl && 'ml')}>{q.text}</h3>
                <div className="space-y-3">
                  {options(q.options.every((o) => o.length <= 48) ? 'auto-rows-fr grid-cols-2 gap-3' : 'gap-3', true)}
                  {alerts}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center justify-between border-t border-border px-8 py-3">
              <button type="button" onClick={() => go(at - 1)} disabled={at === 0} className="inline-flex h-12 w-40 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-border bg-surface text-[15px] font-semibold text-fg disabled:opacity-40">
                <ChevronLeft className="size-4" aria-hidden /> Previous
              </button>
              {nextButton('h-12 w-40 text-[15px]')}
            </div>
          </main>

          <aside aria-label="Question palette" className="flex min-h-0 flex-col overflow-hidden rounded-3xl bg-surface shadow-soft">
            <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-border p-3 text-center">
              <p className="rounded-2xl bg-[#1e3a8a] py-2 text-white">
                <b className="block text-2xl leading-none tabular-nums">{answered}</b>
                <span className="text-xs font-bold">Answered</span>
              </p>
              <p className="rounded-2xl bg-[#EEF0F8] py-2 text-[#1e3a8a]">
                <b className="block text-2xl leading-none tabular-nums">{unanswered}</b>
                <span className="text-xs font-bold">Left</span>
              </p>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <div className="grid grid-cols-5 gap-2">{questions.map((_, i) => cell(i, 'h-11 rounded-xl text-sm'))}</div>
            </div>
            <div className="shrink-0 space-y-3 border-t border-border px-5 py-3">
              {legend}
              {note && <p className="text-xs leading-relaxed text-muted-foreground">{note}</p>}
              <button type="button" onClick={askFinish} disabled={busy || blocked} className="h-12 w-full rounded-full bg-[#1e3a8a] text-[15px] font-semibold text-white transition hover:brightness-110 disabled:opacity-40">
                {finishLabel}
              </button>
            </div>
          </aside>
        </div>
      </div>

      {confirming && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-3 sm:items-center sm:p-6" role="alertdialog" aria-modal="true" aria-labelledby="exam-confirm-title">
          <div className="w-full max-w-md rounded-3xl bg-surface p-5 text-fg shadow-2xl">
            <span className="flex size-11 items-center justify-center rounded-full bg-[#FCEBEE] text-[#C0314F]">
              <TriangleAlert className="size-5" aria-hidden />
            </span>
            <h2 id="exam-confirm-title" className="mt-3 text-xl font-bold">
              Submit your exam?
            </h2>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[
                { k: 'Answered', v: answered, tone: 'bg-[#EEF0F8] text-[#3c4a9e]' },
                { k: 'Not answered', v: unanswered, tone: unanswered > 0 ? 'bg-[#FCEBEE] text-[#9e2f45]' : 'bg-canvas text-fg-2' },
                { k: 'Flagged', v: marked, tone: marked > 0 ? 'bg-butter text-fg' : 'bg-canvas text-fg-2' },
              ].map((x) => (
                <div key={x.k} className={cn('rounded-2xl px-2 py-2.5', x.tone)}>
                  <dd className="text-2xl leading-none font-bold tabular-nums">{x.v}</dd>
                  <dt className="mt-1 text-[11px] font-semibold">{x.k}</dt>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm font-semibold text-[#7d2337]">{confirmText ?? "This is your only attempt. Once you submit, you can't change your answers."}</p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="h-12 rounded-full border-[1.5px] border-[#D7DBEE] bg-surface text-[15px] font-semibold text-[#14153b]">
                Keep going
              </button>
              <button type="button" onClick={finish} disabled={busy} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#1e3a8a] text-[15px] font-semibold text-white disabled:opacity-60">
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                {busy ? 'Submitting…' : 'Yes, submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
