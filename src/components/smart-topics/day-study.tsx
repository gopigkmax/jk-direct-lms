'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check, ChevronLeft, ChevronRight, Flame, Loader2, PauseCircle, Timer, X, Zap } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatStudyTime } from '@/modules/mentorship/domain/gamification'
import { pickQuiz } from '@/modules/mentorship/domain/quiz'
import { NotesViewer, type ViewerFile } from './notes-viewer'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
const FLUSH_EVERY_SECONDS = 10

interface QuizQuestion {
  id: string
  text: string
  options: string[]
}

interface CheckResult {
  correct: number
  total: number
  passMark: number
  passed: boolean
  justPassed: boolean
  studySeconds: number | null
  pointsEarned: number
  speedBonus: number
  fastestRank: number | null
  streak: number
  review: { text: string; options: string[]; chosen: number | null; correctIndex: number; explanation: string | null }[]
}

const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

/**
 * The reading clock. It counts only while the notes are really on screen: the tab is in front and the
 * window has focus. Switch tab, minimise, lock the phone, close the app or go back and it pauses; coming
 * back resumes from where it stopped (the server keeps the total). Every few seconds the seconds counted
 * are sent to the server, which never adds more than really elapsed.
 */
function useReadingClock({ dayNumber, enabled, initialSeconds }: { dayNumber: number; enabled: boolean; initialSeconds: number }) {
  const [seconds, setSeconds] = useState(initialSeconds)
  const [paused, setPaused] = useState(false)
  const pending = useRef(0)

  const flush = useCallback(
    (useBeacon = false) => {
      const add = pending.current
      if (add <= 0) return
      pending.current = 0
      const body = JSON.stringify({ seconds: add })
      const url = `/api/smart-topics/days/${dayNumber}/tick`
      if (useBeacon && typeof navigator.sendBeacon === 'function') navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }))
      else void fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {})
    },
    [dayNumber],
  )

  useEffect(() => {
    if (!enabled) return
    const isActive = () => document.visibilityState === 'visible' && document.hasFocus()
    const sync = () => setPaused(!isActive())
    sync()
    const id = window.setInterval(() => {
      if (!isActive()) return setPaused(true)
      setPaused(false)
      pending.current += 1
      setSeconds((s) => s + 1)
      if (pending.current >= FLUSH_EVERY_SECONDS) flush()
    }, 1000)
    const leave = () => flush(true)
    const onVisibility = () => {
      sync()
      if (document.visibilityState === 'hidden') leave()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', leave)
    window.addEventListener('blur', sync)
    window.addEventListener('focus', sync)
    window.addEventListener('pagehide', leave)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', leave)
      window.removeEventListener('blur', sync)
      window.removeEventListener('focus', sync)
      window.removeEventListener('pagehide', leave)
      flush(true) // going back / leaving the screen: bank what was counted
    }
  }, [enabled, flush])

  return { seconds, paused, flush }
}

/**
 * The chapter quick check as slides: one question at a time with dots for progress. Tapping an answer
 * moves on to the next slide by itself; the dots, Back and Next let the student go back and change one.
 * Submit appears on the last slide once every question is answered.
 */
function SlideQuiz({
  questions,
  answers,
  onAnswer,
  onSubmit,
  busy,
  hint,
}: {
  questions: QuizQuestion[]
  answers: Record<string, number>
  onAnswer: (id: string, option: number) => void
  onSubmit: () => void
  busy: boolean
  hint: string
}) {
  const [at, setAt] = useState(0)
  const advance = useRef<number | null>(null)
  useEffect(() => () => {
    if (advance.current) window.clearTimeout(advance.current)
  }, [])
  const total = questions.length
  const q = questions[at]
  const answered = questions.filter((x) => answers[x.id] !== undefined).length
  const last = at === total - 1
  const go = (i: number) => {
    if (advance.current) window.clearTimeout(advance.current)
    setAt(Math.max(0, Math.min(total - 1, i)))
  }
  const pick = (oi: number) => {
    onAnswer(q.id, oi)
    if (!last) {
      if (advance.current) window.clearTimeout(advance.current)
      advance.current = window.setTimeout(() => setAt((i) => Math.min(total - 1, i + 1)), 350)
    }
  }
  if (!q) return null

  return (
    <div>
      <p className="text-sm text-muted-foreground">{hint}</p>

      {/* progress dots */}
      <div className="mt-4 flex items-center gap-2" role="tablist" aria-label="Questions">
        {questions.map((x, i) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            aria-selected={i === at}
            aria-label={`Question ${i + 1}${answers[x.id] !== undefined ? ', answered' : ''}`}
            onClick={() => go(i)}
            className={cn(
              'h-2.5 flex-1 rounded-full transition-all',
              i === at ? 'bg-[#2757b8]' : answers[x.id] !== undefined ? 'bg-[#2757b8]/40' : 'bg-muted',
            )}
          />
        ))}
      </div>

      {/* the slide */}
      <div key={q.id} className="mt-5 animate-in fade-in slide-in-from-right-4 duration-300">
        <p className="st-num text-[11px] font-bold tracking-[0.12em] text-[#2757b8] uppercase">
          Question {at + 1} of {total}
        </p>
        <p className="mt-2 text-lg font-bold leading-snug">{q.text}</p>
        <div className="mt-4 space-y-2" role="radiogroup" aria-label={`Question ${at + 1}`}>
          {q.options.map((o, oi) => {
            const chosen = answers[q.id] === oi
            return (
              <button
                key={oi}
                type="button"
                role="radio"
                aria-checked={chosen}
                onClick={() => pick(oi)}
                className={cn('flex min-h-12 w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-sm transition-colors', chosen ? 'border-[#2757b8] bg-[#2757b8]/8' : 'border-border bg-muted/60 hover:border-foreground/30')}
              >
                <span className={cn('st-num flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold', chosen ? 'bg-[#2757b8] text-white' : 'bg-white')}>{LETTERS[oi]}</span>
                <span>{o}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <button type="button" onClick={() => go(at - 1)} disabled={at === 0 || busy} className="inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-border hover:bg-muted disabled:opacity-30" aria-label="Previous question">
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        {last ? (
          <button type="button" onClick={onSubmit} disabled={busy || answered < total} className="st-start flex-1 disabled:opacity-50">
            {busy ? 'Checking…' : answered < total ? `${answered} of ${total} answered` : 'Submit'}
          </button>
        ) : (
          <button type="button" onClick={() => go(at + 1)} className="inline-flex h-12 flex-1 items-center justify-center gap-1 rounded-full bg-[#14153b] text-sm font-bold text-white hover:bg-[#25275e]">
            Next <ChevronRight className="size-4" aria-hidden />
          </button>
        )}
      </div>
    </div>
  )
}

/** The five-question pop-up. Opens when the student presses Save; passing saves the day. */
function QuizModal({ dayNumber, open, onClose, onSaved, onPassed }: { dayNumber: number; open: boolean; onClose: () => void; onSaved: () => void; onPassed: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [result, setResult] = useState<CheckResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setQuestions(null)
    setAnswers({})
    setResult(null)
    setError(null)
    try {
      const res = await fetch(`/api/smart-topics/days/${dayNumber}/quiz`, { cache: 'no-store' })
      const body = (await res.json()) as { error?: string; questions?: QuizQuestion[] }
      if (!res.ok || !body.questions) return setError(body.error ?? 'Could not load the questions')
      setQuestions(body.questions)
    } catch {
      setError('Could not load the questions. Check your connection and try again.')
    }
  }, [dayNumber])

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      void load()
    }
    if (!open && d.open) d.close()
  }, [open, load])

  async function submit() {
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/smart-topics/days/${dayNumber}/check`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ answers }) })
    setBusy(false)
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      return setError(body.error ?? 'Something went wrong')
    }
    const r = (await res.json()) as CheckResult
    setResult(r)
    if (r.passed) onPassed() // the day is saved: stop the clock
  }

  const total = questions?.length ?? 0

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => busy && e.preventDefault()}
      className="m-auto w-[min(42rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl border border-border bg-white p-0 text-foreground shadow-xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div className="p-5 sm:p-7">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold tracking-[0.12em] text-[#2757b8] uppercase">{result ? (result.passed ? 'Day saved' : 'Not yet') : 'Quick check'}</p>
            <h2 className="st-display mt-1 text-2xl">{result ? (result.passed ? `${result.correct} of ${result.total} right` : `${result.correct} of ${result.total}. Need ${result.passMark}`) : `Answer all ${total || 5}`}</h2>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close and keep reading" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-border hover:bg-muted disabled:opacity-40">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
            <p role="alert">{error}</p>
            <button type="button" onClick={load} className="mt-2 font-bold underline">Try again</button>
          </div>
        )}

        {!result && !error && !questions && (
          <p className="flex items-center gap-3 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-5 animate-spin" aria-hidden /> Getting your questions…
          </p>
        )}

        {!result && questions && (
          <SlideQuiz
            questions={questions}
            answers={answers}
            onAnswer={(id, oi) => setAnswers((a) => ({ ...a, [id]: oi }))}
            onSubmit={submit}
            busy={busy}
            hint={`Get ${Math.max(1, Math.ceil(total * 0.6))} of ${total} right to save today. The clock stops when you pass.`}
          />
        )}

        {result && (
          <div className="space-y-5">
            {result.passed ? (
              <div className="rounded-xl border border-border p-4">
                {result.justPassed ? (
                  <p className="text-sm font-semibold">
                    Day saved · <span className="st-num text-[#2757b8]">+{result.pointsEarned} points</span>
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">Already saved. No new points for a replay.</p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="st-chip">
                    <Flame className="size-3.5" aria-hidden /> {result.streak} {result.streak === 1 ? "day" : "days"} in a row
                  </span>
                  {result.studySeconds !== null && (
                    <span className="st-chip">
                      <Timer className="size-3.5" aria-hidden /> {formatStudyTime(result.studySeconds)}
                    </span>
                  )}
                  {result.fastestRank !== null && (
                    <span className="st-chip st-chip-gold">
                      <Zap className="size-3.5" aria-hidden /> #{result.fastestRank} quickest{result.speedBonus > 0 ? ` · +${result.speedBonus} speed` : ''}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Look at the answers, read the notes again, and try a fresh set.</p>
            )}

            <ol className="space-y-3">
              {result.review.map((q, i) => (
                <li key={i} className="rounded-2xl bg-muted/60 p-4">
                  <p className="text-sm font-bold">
                    <span className="st-num mr-2 text-[#2757b8]">{i + 1}.</span>
                    {q.text}
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {q.options.map((o, oi) => {
                      const right = oi === q.correctIndex
                      const wrong = oi === q.chosen && !right
                      return (
                        <li key={oi} className={cn('flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm', right && 'bg-emerald-50 font-semibold text-emerald-800', wrong && 'bg-red-50 text-red-700')}>
                          {right ? <Check className="size-4 shrink-0" aria-label="Correct answer" /> : wrong ? <X className="size-4 shrink-0" aria-label="Your answer" /> : <span className="size-4 shrink-0" />}
                          {o}
                        </li>
                      )
                    })}
                  </ul>
                  {q.explanation && <p className="mt-2 rounded-lg bg-muted/60 p-2.5 text-xs text-muted-foreground">{q.explanation}</p>}
                </li>
              ))}
            </ol>

            {result.passed ? (
              <button type="button" onClick={onSaved} className="st-start w-full">
                Done
              </button>
            ) : (
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={load} className="st-start flex-1">
                  Try a new set
                </button>
                <button type="button" onClick={onClose} className="inline-flex h-[3.25rem] flex-1 items-center justify-center rounded-full border border-border text-sm font-bold hover:bg-muted">
                  Back to the notes
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </dialog>
  )
}

/**
 * What the Save pop-up looks like to a student, for the director: five random questions from the day's bank, with
 * the right answer shown the moment you tap. Nothing is saved: a director is not on the programme.
 */
function PreviewQuizModal({ open, onClose, bank }: { open: boolean; onClose: () => void; bank: { text: string; options: string[]; correctIndex: number; explanation: string | null }[] }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [drawn, setDrawn] = useState<typeof bank>([])
  const [picked, setPicked] = useState<Record<number, number>>({})

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      setDrawn(pickQuiz(bank))
      setPicked({})
      d.showModal()
    }
    if (!open && d.open) d.close()
  }, [open, bank])

  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(42rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl border border-border bg-white p-0 text-foreground shadow-xl backdrop:bg-black/70 backdrop:backdrop-blur-sm">
      <div className="p-5 sm:p-7">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold tracking-[0.12em] text-[#2757b8] uppercase">Preview · nothing is saved</p>
            <h2 className="st-display mt-1 text-2xl">{drawn.length ? `The ${drawn.length} questions a student gets` : 'No questions yet'}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close preview" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-border hover:bg-muted">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {drawn.length === 0 && <p className="text-sm text-muted-foreground">Add questions with Edit this day, and students will get five of them when they press Save.</p>}
        <ol className="space-y-5">
          {drawn.map((q, qi) => (
            <li key={qi}>
              <p className="font-bold leading-snug">
                <span className="st-num mr-2 text-[#2757b8]">{qi + 1}.</span>
                {q.text}
              </p>
              <div className="mt-3 space-y-2">
                {q.options.map((o, oi) => {
                  const chosen = picked[qi] !== undefined
                  const right = chosen && oi === q.correctIndex
                  const wrong = chosen && picked[qi] === oi && oi !== q.correctIndex
                  return (
                    <button
                      key={oi}
                      type="button"
                      disabled={chosen}
                      onClick={() => setPicked((p) => ({ ...p, [qi]: oi }))}
                      className={cn('flex min-h-12 w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-sm', !chosen && 'border-border bg-muted/60 hover:border-foreground/30', right && 'border-emerald-400 bg-emerald-50', wrong && 'border-red-400 bg-red-50', chosen && !right && !wrong && 'border-transparent bg-muted/60 opacity-70')}
                    >
                      <span className="st-num flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold">{right ? <Check className="size-4" aria-label="Correct" /> : wrong ? <X className="size-4" aria-label="Wrong" /> : LETTERS[oi]}</span>
                      {o}
                    </button>
                  )
                })}
              </div>
              {picked[qi] !== undefined && q.explanation && <p className="mt-2 rounded-lg bg-muted/60 p-2.5 text-xs text-muted-foreground">{q.explanation}</p>}
            </li>
          ))}
        </ol>
      </div>
    </dialog>
  )
}

/**
 * One day, simply: read the notes one page at a time, glance at the key facts, press Save. A reading clock runs
 * while the notes are on screen (and pauses when they are not). Save opens a pop-up of five random questions;
 * 3 right saves the day, stops the clock and earns points: the sooner you finish compared with your batch, the
 * more speed points, and those feed the league ranking.
 */
export function DayStudy(props: {
  dayNumber: number
  files: ViewerFile[]
  watermark: string
  keyFacts: string[]
  typedNotes: React.ReactNode
  myNotes: React.ReactNode
  quizSize: number
  passMark: number
  isRead: boolean
  checkPassed: boolean
  /** Active reading seconds already on the clock (so it resumes), or the saved time once the day is saved. */
  initialSeconds: number
  backHref: string
  fastest: { name: string; seconds: number; mine: boolean }[]
  /** A director looks the day over: no clock, no Save, and the question bank is shown with its answers. */
  director?: boolean
  review?: { text: string; options: string[]; correctIndex: number; explanation: string | null }[]
}) {
  const { dayNumber, files, keyFacts, director } = props
  const router = useRouter()
  const [reachedEnd, setReachedEnd] = useState(files.length === 0 || props.isRead || Boolean(director))
  const [saved, setSaved] = useState(props.checkPassed || props.isRead)
  const [quizOpen, setQuizOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const timed = !director && !saved
  const { seconds, paused, flush } = useReadingClock({ dayNumber, enabled: timed, initialSeconds: props.initialSeconds })

  // The first time this day is opened, tell the server (the clock itself reports its seconds).
  useEffect(() => {
    if (timed) void fetch(`/api/smart-topics/days/${dayNumber}/open`, { method: 'POST' }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayNumber])

  async function save() {
    if (props.quizSize > 0) {
      flush() // bank the seconds so far before the quiz
      setQuizOpen(true)
      return
    }
    // A day with no questions: Save simply marks it read.
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/smart-topics/days/${dayNumber}/read`, { method: 'POST' })
    setBusy(false)
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Something went wrong')
    setSaved(true)
    router.push(props.backHref)
    router.refresh()
  }

  return (
    <div className="space-y-4 pb-28 sm:space-y-6">
      {props.fastest.length > 0 && (
        <div className="st-glass flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
          <span className="st-display text-xs">Quickest</span>
          {props.fastest.map((f, i) => (
            <span key={i} className={f.mine ? 'font-bold text-[#2757b8]' : 'text-foreground/80'}>
              {i + 1}. {f.mine ? 'You' : f.name} <span className="st-num font-bold">{formatStudyTime(f.seconds)}</span>
            </span>
          ))}
        </div>
      )}

      {files.length > 0 ? (
        <NotesViewer files={files} name={props.watermark} onReachedEnd={() => setReachedEnd(true)} />
      ) : (
        <p className="sticker-flat p-6 text-sm text-muted-foreground">The handwritten notes for this day are not uploaded yet.</p>
      )}

      {keyFacts.length > 0 && (
        <section className="st-glass p-4 sm:p-6">
          <h2 className="st-display mb-3 text-lg">Must remember</h2>
          <ol className="space-y-2.5">
            {keyFacts.map((f, i) => (
              <li key={i} className="ml flex gap-3 text-[15px] leading-snug">
                <span className="st-num mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#2757b8] text-xs font-bold text-[#14153b]">{i + 1}</span>
                {f}
              </li>
            ))}
          </ol>
        </section>
      )}

      {props.typedNotes}
      {props.myNotes}

      {director && (props.review?.length ?? 0) > 0 && (
        <section className="st-glass p-4 sm:p-6">
          <h2 className="st-display mb-1 text-lg">Quick check bank</h2>
          <p className="mb-4 text-xs text-muted-foreground">{props.review?.length} questions. Students get 5 at random each time they press Save.</p>
          <ol className="space-y-3">
            {props.review?.map((q, i) => (
              <li key={i} className="sticker-flat p-4">
                <p className="font-semibold">
                  <span className="mr-2 text-[#2757b8]">Q{i + 1}.</span>
                  {q.text}
                </p>
                <ul className="mt-2 space-y-1.5">
                  {q.options.map((o, oi) => (
                    <li key={oi} className={cn('flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm', oi === q.correctIndex && 'bg-emerald-50 font-medium text-emerald-950')}>
                      {oi === q.correctIndex ? <Check className="size-4 shrink-0" aria-label="Correct answer" /> : <span className="size-4 shrink-0" />}
                      {o}
                    </li>
                  ))}
                </ul>
                {q.explanation && <p className="mt-2 rounded-lg bg-muted p-2.5 text-sm">{q.explanation}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {director && (
        <div className="sticky bottom-3 z-10">
          <div className="st-glass flex items-center gap-3 border-[#2757b8]/40 bg-white/95 px-4 py-3 shadow-lg">
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Timer className="size-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="st-num block text-xl leading-none font-bold">00:00</span>
                <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">Students&apos; reading clock runs here</span>
              </span>
            </span>
            <button type="button" onClick={() => setPreviewOpen(true)} className="st-start ml-auto !h-11 !px-6 !text-sm">
              Save
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-muted-foreground">Preview: Save shows the questions a student would get. Nothing is saved.</p>
        </div>
      )}
      {director && <PreviewQuizModal open={previewOpen} onClose={() => setPreviewOpen(false)} bank={props.review ?? []} />}

      {!director && (
        <div className="sticky bottom-3 z-10">
          <div className="st-glass flex items-center gap-3 border-[#2757b8]/40 bg-white/95 px-4 py-3 shadow-lg">
            {saved ? (
              <>
                <span className="flex min-w-0 flex-1 items-center gap-2 text-sm font-bold text-[#2757b8]">
                  <Check className="size-5 shrink-0" aria-hidden />
                  <span className="truncate">Saved{props.initialSeconds > 0 ? ` · ${formatStudyTime(props.initialSeconds)}` : ''}</span>
                </span>
                <Link href={props.backHref} className="st-start !h-11 !px-5 !text-sm">
                  Back
                </Link>
              </>
            ) : (
              <>
                <span className="flex min-w-0 items-center gap-2.5" aria-live="off">
                  <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', paused ? 'bg-amber-50 text-amber-700' : 'bg-foreground text-background')}>
                    {paused ? <PauseCircle className="size-5" aria-hidden /> : <Timer className="size-5" aria-hidden />}
                  </span>
                  <span className="min-w-0">
                    <span className="st-num block text-xl leading-none font-bold">{clock(seconds)}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{paused ? 'Paused. Come back to the notes to continue' : 'Reading time'}</span>
                  </span>
                </span>
                <span className="ml-auto flex flex-col items-end">
                  <button type="button" onClick={save} disabled={!reachedEnd || busy} className="st-start !h-11 !px-6 !text-sm disabled:opacity-40 disabled:!shadow-none disabled:[animation:none]">
                    {busy ? 'Saving…' : 'Save'}
                  </button>
                  {!reachedEnd && <span className="mt-1 text-[10px] text-muted-foreground">Read to the last page first</span>}
                </span>
              </>
            )}
          </div>
          {error && <p role="alert" className="mt-2 text-center text-sm text-red-700">{error}</p>}
        </div>
      )}

      {!director && (
        <QuizModal
          dayNumber={dayNumber}
          open={quizOpen}
          onClose={() => setQuizOpen(false)}
          onPassed={() => {
            flush()
            setSaved(true)
          }}
          onSaved={() => {
            setQuizOpen(false)
            router.push(props.backHref)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}
