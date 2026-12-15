'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check, ChevronLeft, Flame, Lightbulb, Loader2, PauseCircle, PencilLine, RotateCcw, Timer, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatStudyTime, PASS_POINTS, RIGHT_POINTS, WRONG_PENALTY, type Medal } from '@/modules/mentorship/domain/gamification'
import { splitAtBlank } from '@/modules/mentorship/domain/blank-answer'
import { pickQuiz } from '@/modules/mentorship/domain/quiz'
import { MedalBadge, StreakFire } from './badges'
import { inLanguage, QuestionLanguageToggle, useStudyLanguage } from '@/components/study-language'
import type { MlText } from '@/modules/mentorship/domain/bilingual'
import { NotesViewer, type ViewerFile } from './notes-viewer'
import { ScoreReport, type ReportRow } from './score-report'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
const FLUSH_EVERY_SECONDS = 10
const MEDAL_NAME: Record<Medal, string> = {
  gold: 'Gold',
  silver: 'Silver',
  bronze: 'Bronze',
}

type Step = 'read' | 'facts' | 'quiz'

interface QuizQuestion {
  id: string
  kind: 'blank' | 'choice'
  text: string
  options: string[]
  ml?: MlText
}

interface ReviewItem {
  kind: 'blank' | 'choice'
  text: string
  given: string | number | null
  right: boolean
  answer: string
  options: string[]
  correctIndex: number
  explanation: string | null
  ml?: MlText
}

interface CheckResult {
  correct: number
  total: number
  studySeconds: number | null
  pointsEarned: number
  speedBonus: number
  fastestRank: number | null
  medal: Medal | null
  streak: number
  review: ReviewItem[]
}

export interface FastPerson {
  name: string
  seconds: number
  mine: boolean
  medal: Medal | null
  streak: number
}

export interface BankQuestion {
  text: string
  answer: string | null
  acceptedAnswers: string[]
  options: string[]
  correctIndex: number
  explanation: string | null
}

const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

/**
 * The study clock. It counts only while the day is really on screen: the tab is in front and the window has
 * focus. Switch tab, minimise or lock the phone and it pauses; coming back resumes (the server keeps the total,
 * and never adds more than really elapsed). It runs through the notes, the key facts and the quick check, and
 * stops when the day is saved: that total is the time that ranks the batch for the speed medals.
 * While `hold` is on (the notes or the questions are still loading) it does not count: waiting for the
 * network is never study time.
 */
function useStudyClock({ dayNumber, enabled, hold, initialSeconds }: { dayNumber: number; enabled: boolean; hold: boolean; initialSeconds: number }) {
  const [seconds, setSeconds] = useState(initialSeconds)
  const [paused, setPaused] = useState(false)
  const pending = useRef(0)
  const holding = useRef(hold)
  useEffect(() => {
    holding.current = hold
  }, [hold])

  const flush = useCallback(
    async (useBeacon = false) => {
      const add = pending.current
      if (add <= 0) return
      pending.current = 0
      const body = JSON.stringify({ seconds: add })
      const url = `/api/smart-topics/days/${dayNumber}/tick`
      if (useBeacon && typeof navigator.sendBeacon === 'function') {
        navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }))
        return
      }
      await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {})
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
      if (holding.current) return
      pending.current += 1
      setSeconds((s) => s + 1)
      if (pending.current >= FLUSH_EVERY_SECONDS) void flush()
    }, 1000)
    const leave = () => void flush(true)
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
      void flush(true)
    }
  }, [enabled, flush])

  return { seconds, paused, flush }
}

/** The compact clock in the step rail. It shows a spinner while it waits for something to load. */
function MiniTimer({ seconds, paused, stopped, waiting }: { seconds: number; paused: boolean; stopped?: boolean; waiting?: boolean }) {
  return (
    <span
      role="timer"
      aria-label={waiting ? 'The clock starts when the page has loaded' : `Time on this day ${clock(seconds)}`}
      title={waiting ? 'The clock starts when the page has loaded' : undefined}
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold tabular-nums',
        stopped ? 'bg-[#e9eefa] text-[#1b3380]' : paused ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200' : waiting ? 'bg-[#e9eefa] text-[#606774]' : 'bg-night text-on-night',
      )}
    >
      {paused && !stopped ? (
        <PauseCircle className="size-3.5" aria-hidden />
      ) : waiting && !stopped ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
      ) : (
        <span className={cn('size-1.5 rounded-full', stopped ? 'bg-[#1e3a8a]' : 'animate-pulse bg-[#f2b705]')} aria-hidden />
      )}
      {clock(seconds)}
    </span>
  )
}

/** The three steps of a day, as a rail. Done steps get a tick; the current one is navy. */
function StepRail({ step, done, canGo, onGo, timer }: { step: Step; done: Record<Step, boolean>; canGo: (s: Step) => boolean; onGo: (s: Step) => void; timer: React.ReactNode }) {
  const steps: { key: Step; label: string; short: string }[] = [
    { key: 'read', label: 'Notes', short: 'Notes' },
    { key: 'facts', label: 'Key facts', short: 'Facts' },
    { key: 'quiz', label: 'Quick check', short: 'Quiz' },
  ]
  return (
    <div className="sticky top-[calc(var(--view-as-h,0px)+var(--bar-h)+0.5rem)] z-10 flex items-center gap-1.5 rounded-2xl bg-surface p-1.5 shadow-[0_8px_24px_-16px_rgba(27,34,51,0.4)] ring-1 ring-[#e5e9f0] backdrop-blur sm:gap-2">
      <ol className="flex min-w-0 flex-1 items-center gap-0.5 sm:gap-1">
        {steps.map((s, i) => {
          const on = s.key === step
          const ok = done[s.key]
          return (
            <li key={s.key} className={cn('flex min-w-0 items-center gap-0.5 sm:flex-1 sm:gap-1', on ? 'flex-[2.4]' : 'flex-1')}>
              <button
                type="button"
                disabled={!canGo(s.key)}
                onClick={() => onGo(s.key)}
                aria-current={on ? 'step' : undefined}
                aria-label={s.label}
                className={cn(
                  'flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-1.5 text-[13px] font-semibold transition sm:px-2',
                  on ? 'bg-night text-on-night' : ok ? 'text-[#1b3380] hover:bg-[#e9eefa]' : 'text-[#898f9c] hover:bg-[#f4f8f6]',
                  'disabled:cursor-not-allowed disabled:hover:bg-transparent',
                )}
              >
                <span
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-full text-[11px]',
                    on ? 'bg-[#f2b705] text-[color:var(--pc-on-color)]' : ok ? 'bg-[#1e3a8a] text-white' : 'bg-[#ebeef4] text-[#898f9c]',
                  )}
                >
                  {ok && !on ? <Check className="size-3" strokeWidth={3} aria-hidden /> : i + 1}
                </span>
                <span className={cn('truncate', !on && 'max-sm:sr-only')}>
                  <span className="sm:hidden">{s.short}</span>
                  <span className="hidden sm:inline">{s.label}</span>
                </span>
              </button>
              {i < steps.length - 1 && <span className="h-px w-2 shrink-0 bg-[#e5e9f0] sm:w-4" aria-hidden />}
            </li>
          )
        })}
      </ol>
      {timer}
    </div>
  )
}

/** The quickest students to save this day, with their medals and streak fire. */
function Quickest({ people }: { people: FastPerson[] }) {
  if (people.length === 0) return null
  return (
    <div className="flex items-center gap-3 overflow-x-auto rounded-3xl bg-surface px-4 py-3 shadow-soft">
      <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[#606774]">
        <Trophy className="size-4 text-[#f2b705]" aria-hidden /> Quickest
      </span>
      {people.slice(0, 3).map((f, i) => (
        <span key={i} className={cn('flex shrink-0 items-center gap-1.5 rounded-full py-1 pr-3 pl-1 text-sm', f.mine ? 'bg-[#fff2cc] font-semibold' : 'bg-[#f4f8f6] font-semibold')}>
          {f.medal ? <MedalBadge medal={f.medal} size="sm" /> : <span className="size-5" />}
          {f.mine ? 'You' : f.name}
          <StreakFire streak={f.streak} showCount={false} />
          <span className="st-num text-xs font-bold text-[#606774]">{formatStudyTime(f.seconds)}</span>
        </span>
      ))}
    </div>
  )
}

/**
 * Step 2: every key fact gets its own "Got it", so each one is really read. Phones: the whole screen, one fact
 * at a time (nothing to scroll). From lg: the list on the page.
 */
function FactsStep({
  facts,
  acked,
  onAck,
  onContinue,
  onBackToNotes,
  timer,
  busy,
  finalLabel,
  error,
}: {
  facts: string[]
  acked: boolean[]
  onAck: (i: number) => void
  onContinue: () => void
  onBackToNotes: () => void
  /** The study clock, shown in the full-screen header on phones. */
  timer?: React.ReactNode
  busy: boolean
  finalLabel: string
  error: string | null
}) {
  const count = acked.filter(Boolean).length
  const all = count === facts.length
  const [at, setAt] = useState(() => Math.max(0, acked.indexOf(false)))
  const last = at === facts.length - 1
  /** The first fact still unticked, other than the one on screen. */
  const otherLeft = acked.findIndex((a, i) => i !== at && !a)
  const gotIt = () => {
    onAck(at)
    if (!last) return setAt(at + 1)
    if (otherLeft >= 0) return setAt(otherLeft)
    onContinue()
  }
  const finishing = last && otherLeft < 0
  return (
    <>
      {facts.length > 0 && (
        <section className="flex flex-col bg-surface max-lg:fixed max-lg:inset-0 max-lg:z-[60] lg:hidden">
          <header className="flex shrink-0 items-center gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
            <button type="button" onClick={onBackToNotes} aria-label="Back to the notes" className="flex size-10 shrink-0 items-center justify-center rounded-full ring-1 ring-[#e5e9f0]">
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1e3a8a]">
              <Lightbulb className="size-4" aria-hidden /> Key fact <span className="st-num">{at + 1}</span> / <span className="st-num">{facts.length}</span>
            </span>
            {timer && <span className="ml-auto">{timer}</span>}
          </header>
          <span className="block h-1 shrink-0 bg-[#ebeef4]" aria-hidden>
            <span className="block h-full bg-[#f2b705] transition-[width] duration-300" style={{ width: `${(count / facts.length) * 100}%` }} />
          </span>
          {/* my-auto centres a short fact and still lets a very long one scroll from its top. */}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-4">
            <div key={at} className={cn('animate-in fade-in slide-in-from-right-4 my-auto rounded-3xl p-5 ring-1 duration-300', acked[at] ? 'bg-[#e9eefa] ring-[#1e3a8a]/40' : 'bg-[#f4f8f6] ring-[#e5e9f0]')}>
              <span className={cn('st-num flex size-10 items-center justify-center rounded-full text-sm font-semibold', acked[at] ? 'bg-[#1e3a8a] text-white' : 'bg-surface text-[#1b3380] ring-1 ring-[#e5e9f0]')}>
                {acked[at] ? <Check className="size-5" strokeWidth={3} aria-label="Ticked" /> : at + 1}
              </span>
              <p className="ml mt-4 text-xl leading-relaxed font-semibold break-words text-[#1a1f2b]">{facts[at]}</p>
            </div>
          </div>
          {error && (
            <p role="alert" className="px-4 pb-2 text-center text-sm text-red-700">
              {error}
            </p>
          )}
          <footer className="flex shrink-0 items-center gap-2 border-t border-[#ebeef4] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button type="button" onClick={() => setAt(Math.max(0, at - 1))} disabled={at === 0 || busy} aria-label="Previous fact" className="flex size-12 shrink-0 items-center justify-center rounded-full ring-1 ring-[#e5e9f0] disabled:opacity-30">
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <button type="button" onClick={gotIt} disabled={busy} className="st-start !h-12 flex-1 !rounded-full disabled:!shadow-none disabled:[animation:none]">
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {finishing ? finalLabel : acked[at] ? 'Next' : 'Got it'}
              {!busy && <ArrowRight className="size-4" aria-hidden />}
            </button>
          </footer>
        </section>
      )}

      {/* No overflow-hidden here: it would trap the sticky button bar inside the card. */}
      <section className={cn('rounded-3xl bg-surface shadow-soft', facts.length > 0 && 'max-lg:hidden')}>
        <header className="flex items-center gap-3 rounded-t-2xl bg-lilac px-4 py-3.5 text-fg sm:px-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f2b705] text-[color:var(--pc-on-color)]">
            <Lightbulb className="size-5" aria-hidden />
          </span>
          <h2 className="min-w-0 flex-1 text-lg leading-tight font-semibold">Must remember</h2>
          <span className="st-num shrink-0 text-sm font-semibold text-fg">
            {count}/{facts.length}
          </span>
        </header>
        <span className="block h-1 bg-[#ebeef4]">
          <span className="block h-full bg-[#f2b705] transition-all duration-300" style={{ width: `${(count / Math.max(1, facts.length)) * 100}%` }} />
        </span>
        <ol className="space-y-2.5 p-4">
          {facts.map((f, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => onAck(i)}
                aria-pressed={acked[i]}
                className={cn('flex w-full items-start gap-3 rounded-xl p-4 text-left ring-1 transition', acked[i] ? 'bg-[#e9eefa] ring-[#1e3a8a]/40' : 'bg-surface ring-[#e5e9f0] hover:ring-[#1e3a8a]/60')}
              >
                <span className={cn('st-num flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold', acked[i] ? 'bg-[#1e3a8a] text-white' : 'bg-[#f4f8f6] text-[#1b3380] ring-1 ring-[#e5e9f0]')}>
                  {acked[i] ? <Check className="size-4 animate-[st-pop_0.3s_ease-out]" strokeWidth={3} aria-hidden /> : i + 1}
                </span>
                <span className="ml min-w-0 flex-1 text-[15px] leading-snug font-semibold text-[#1a1f2b]">{f}</span>
                <span className={cn('mt-0.5 shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold', acked[i] ? 'bg-surface text-[#1b3380]' : 'bg-night text-on-night')}>{acked[i] ? 'Got it' : 'Tick'}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="sticky bottom-0 z-20 rounded-b-2xl border-t border-[#ebeef4] bg-surface p-4 backdrop-blur">
          <button type="button" onClick={onContinue} disabled={!all || busy} className="st-start !h-12 w-full !rounded-full disabled:opacity-40 disabled:!shadow-none disabled:[animation:none]">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {all ? finalLabel : `Tick ${facts.length - count} more to continue`}
            {all && !busy && <ArrowRight className="size-4" aria-hidden />}
          </button>
          {error && (
            <p role="alert" className="mt-2 text-center text-sm text-red-700">
              {error}
            </p>
          )}
        </div>
      </section>
    </>
  )
}

/** One fill-in-the-blank sentence with a text box where the gap is. */
function BlankSentence({
  text,
  value,
  onChange,
  onEnter,
  enterHint,
  disabled,
}: {
  text: string
  value: string
  onChange: (v: string) => void
  onEnter: () => void
  enterHint: 'next' | 'done'
  disabled?: boolean
}) {
  const { before, after } = splitAtBlank(text)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.focus({ preventScroll: true }), [text])
  return (
    <p className="text-[17px] leading-[2.3] font-bold break-words sm:text-xl sm:leading-[2.4]">
      {before}
      <input
        ref={ref}
        value={value}
        readOnly={disabled}
        enterKeyHint={enterHint}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), onEnter())}
        aria-label="Your answer for the blank"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={120}
        placeholder="type here"
        style={{ width: `${Math.max(7, Math.min(22, value.length + 2))}ch` }}
        className="mx-1 inline-block h-10 max-w-full rounded-lg border-b-[3px] border-[#1e3a8a] bg-[#e9eefa] px-2 align-middle text-base font-semibold text-[#1a1f2b] placeholder:font-semibold placeholder:text-[#898f9c] focus:border-[#f2b705] focus:bg-[#fff2cc] focus:outline-none sm:text-lg"
      />
      {after}
    </p>
  )
}

/** One question of the director's preview, with its answer filled in. */
function PreviewRow({ q, i }: { q: BankQuestion; i: number }) {
  const { before, after } = splitAtBlank(q.text)
  return (
    <li className="rounded-xl bg-emerald-50/60 p-3.5 text-sm leading-relaxed ring-1 ring-emerald-200">
      <span className="st-num mr-1.5 font-semibold text-[#898f9c]">{i + 1}.</span>
      {q.answer ? (
        <>
          {before}
          <b className="rounded bg-emerald-100 px-1 text-emerald-900">{q.answer}</b>
          {after}
        </>
      ) : (
        <>
          {q.text} <b className="rounded bg-emerald-100 px-1 text-emerald-900">{q.options[q.correctIndex]}</b>
        </>
      )}
      {q.explanation && <p className="mt-1.5 text-xs text-[#606774]">{q.explanation}</p>}
    </li>
  )
}

/** A saved quick check on the app's result screen: marks, right/wrong/skipped, mistakes with the right answers. */
function QuizReport({ dayNumber, items, children }: { dayNumber: number; items: ReviewItem[]; children?: React.ReactNode }) {
  const rows: ReportRow[] = items.map((r) => {
    const skipped = r.given === null || r.given === ''
    return {
      text: r.text,
      options: r.kind === 'blank' ? [] : r.options,
      correctIndex: r.correctIndex,
      chosen: typeof r.given === 'number' ? r.given : null,
      right: r.right,
      skipped,
      explanation: r.explanation,
      ml: r.ml,
      typed: r.kind === 'blank' ? String(r.given ?? '') : null,
      answer: r.kind === 'blank' ? r.answer : undefined,
    }
  })
  const correct = rows.filter((r) => r.right).length
  const skipped = rows.filter((r) => r.skipped).length
  return (
    <ScoreReport
      title={`Day ${dayNumber} quick check`}
      marks={correct}
      total={rows.length}
      pct={rows.length ? Math.round((correct / rows.length) * 100) : 0}
      correct={correct}
      wrong={rows.length - correct - skipped}
      skipped={skipped}
      rows={rows}
    >
      {children}
    </ScoreReport>
  )
}

/** Where a saved day leads: the next day if it is open, or when it opens. */
export interface DayAfter {
  backHref: string
  /** The next day's page, if it is already open (a catch-up day). */
  nextHref: string | null
  /** "Sat, 5 Dec": when the next day opens, if it is not open yet. */
  nextOpens: string | null
}

/** The close of a saved day: well done, what comes next, and the way back. */
function DayComplete({ dayNumber, streak, after }: { dayNumber: number; streak: number; after: DayAfter }) {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e3a8a] to-[#1b3380] p-5 text-white sm:p-6">
      <span className="pointer-events-none absolute -top-10 -right-8 size-36 rounded-full bg-white/10" aria-hidden />
      <span className="pointer-events-none absolute -bottom-12 left-1/3 size-28 rounded-full bg-[#f2b705]/20" aria-hidden />
      <p className="relative text-[11px] font-semibold text-[#f2b705]">Day {dayNumber} complete</p>
      <p className="relative mt-1 text-2xl leading-tight font-semibold">{after.nextHref ? 'Nice work. Keep going!' : 'That’s today done. See you tomorrow!'}</p>
      <p className="relative mt-1.5 text-sm text-white/80">
        {after.nextHref
          ? `Day ${dayNumber + 1} is open, so you can catch up now.`
          : after.nextOpens
            ? `Day ${dayNumber + 1} opens on ${after.nextOpens}. Come back then to make it ${streak + 1} days in a row.`
            : 'You have reached the end of the programme.'}
      </p>
      <div className="relative mt-4 grid gap-2 sm:grid-cols-2">
        {after.nextHref && (
          <Link href={after.nextHref} className="st-start !h-12 !rounded-full">
            Start day {dayNumber + 1} <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
        <Link href={after.backHref} className={cn('inline-flex h-12 items-center justify-center rounded-full text-sm font-bold', after.nextHref ? 'bg-white/15 hover:bg-white/20' : 'st-start !rounded-full sm:col-span-2')}>
          Back to Smart Topics
        </Link>
      </div>
    </section>
  )
}

/**
 * Step 3: the quick check, one question at a time: pick one of four options, then Next. There is ONE attempt:
 * the last button, "Save day", hands it in, saves the day and stops the clock. Then the result shows.
 */
function QuizStep({
  dayNumber,
  beforeSubmit,
  onSaved,
  onBackToNotes,
  onWaiting,
  after,
  timer,
}: {
  dayNumber: number
  /** The study clock, shown in the full-screen header on phones. */
  timer?: React.ReactNode
  beforeSubmit: () => Promise<void>
  onSaved: () => void
  onBackToNotes: () => void
  /** True while the questions load or the answers are being marked: the clock holds. */
  onWaiting: (waiting: boolean) => void
  after: DayAfter
}) {
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null)
  const [answers, setAnswers] = useState<Record<string, string | number>>({})
  const [at, setAt] = useState(0)
  const [result, setResult] = useState<CheckResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [language] = useStudyLanguage()
  const waiting = (!questions && !error) || busy
  useEffect(() => onWaiting(waiting), [waiting, onWaiting])

  const fetchQuestions = useCallback(async () => {
    try {
      const res = await fetch(`/api/smart-topics/days/${dayNumber}/quiz`, {
        cache: 'no-store',
      })
      const body = (await res.json()) as {
        error?: string
        questions?: QuizQuestion[]
      }
      if (!res.ok || !body.questions) return setError(body.error ?? 'Could not load the questions')
      setQuestions(body.questions)
    } catch {
      setError('Could not load the questions. Check your connection and try again.')
    }
  }, [dayNumber])

  /** After a failed load. */
  function load() {
    setError(null)
    void fetchQuestions()
  }

  // First draw on mount; state is set only once the request answers.
  useEffect(() => {
    let live = true
    fetch(`/api/smart-topics/days/${dayNumber}/quiz`, { cache: 'no-store' })
      .then(async (res) => {
        const body = (await res.json()) as {
          error?: string
          questions?: QuizQuestion[]
        }
        if (!live) return
        if (!res.ok || !body.questions) setError(body.error ?? 'Could not load the questions')
        else setQuestions(body.questions)
      })
      .catch(() => {
        if (live) setError('Could not load the questions. Check your connection and try again.')
      })
    return () => {
      live = false
    }
  }, [dayNumber])

  // A second tap while the first is still being marked would count as a second try: one at a time.
  const sending = useRef(false)
  async function submit() {
    if (!questions || sending.current) return
    sending.current = true
    setBusy(true)
    setError(null)
    try {
      await beforeSubmit().catch(() => {})
      const payload = Object.fromEntries(questions.map((q) => [q.id, answers[q.id] ?? (q.kind === 'blank' ? '' : null)]))
      const res = await fetch(`/api/smart-topics/days/${dayNumber}/check`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ answers: payload }),
      })
      // Saved already (an earlier send got through): reload to show the saved day.
      if (res.status === 409) return window.location.reload()
      if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Something went wrong. Tap Save day again.')
      const r = (await res.json()) as CheckResult
      setResult(r)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      onSaved()
    } catch {
      setError('Could not reach the server. Check your connection and tap Save day again.')
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  if (error && !questions)
    return (
      <div className="rounded-2xl bg-red-50 p-5 text-sm text-red-700 ring-1 ring-red-200">
        <p role="alert">{error}</p>
        <button type="button" onClick={load} className="mt-2 font-bold underline">
          Try again
        </button>
      </div>
    )
  if (!questions)
    return (
      <p className="flex items-center justify-center gap-3 rounded-3xl bg-surface py-14 text-sm text-[#606774] shadow-soft">
        <Loader2 className="size-5 animate-spin" aria-hidden /> Getting your questions…
      </p>
    )

  if (result) {
    const wrong = result.total - result.correct
    return (
      <div className="space-y-3 sm:space-y-4">
        <QuizReport dayNumber={dayNumber} items={result.review}>
          <section className="rounded-3xl bg-sage p-3.5 text-fg sm:p-4">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-lg leading-tight font-semibold">Day saved · +{result.pointsEarned} points</p>
                <p className="st-num mt-0.5 text-xs text-fg-2">
                  {PASS_POINTS} for the day + {RIGHT_POINTS}×{result.correct} right{wrong > 0 ? ` − ${WRONG_PENALTY}×${wrong} wrong` : ''}
                  {result.speedBonus > 0 ? ` + ${result.speedBonus} speed` : ''}
                </p>
              </div>
              {result.medal && <MedalBadge medal={result.medal} size="lg" />}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {result.studySeconds !== null && (
                <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-xs font-semibold">
                  <Timer className="size-3.5" aria-hidden /> {formatStudyTime(result.studySeconds)}
                </span>
              )}
              <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-xs font-semibold">
                <Flame className={cn('size-3.5', result.streak >= 5 && 'fill-[#f2b705] text-[#f0507b]')} aria-hidden /> {result.streak} {result.streak === 1 ? 'day' : 'days'} in a row
              </span>
              {result.medal && (
                <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#f2b705] px-3 text-xs font-semibold text-[color:var(--pc-on-color)]">
                  {MEDAL_NAME[result.medal]} · #{result.fastestRank} quickest so far
                </span>
              )}
            </div>
          </section>
        </QuizReport>
        <DayComplete dayNumber={dayNumber} streak={result.streak} after={after} />
      </div>
    )
  }

  const total = questions.length
  const q = inLanguage(questions[at], language)
  const last = at === total - 1
  const filled = (x: QuizQuestion) => (x.kind === 'blank' ? String(answers[x.id] ?? '').trim().length > 0 : answers[x.id] !== undefined)
  const answered = questions.filter(filled).length
  const firstEmpty = questions.findIndex((x) => !filled(x))
  // The first empty one other than this: where the button on the last question sends you.
  const otherEmpty = questions.findIndex((x, i) => i !== at && !filled(x))
  /** Next question; on the last one, mark them all, or go to the first one still empty. */
  const next = () => {
    if (busy) return
    if (!last) return setAt(at + 1)
    if (firstEmpty < 0) return void submit()
    if (otherEmpty >= 0) setAt(otherEmpty)
  }
  // Tapping a button while typing must not take the focus off the answer box first: on a phone that closes the
  // keyboard, the page jumps, and the tap lands on nothing (so it took two or three taps to go on).
  const keepFocus = (e: React.MouseEvent) => e.preventDefault()

  const chosen = filled(q)
  const progress = (answered / total) * 100

  return (
    // Phones: the quiz takes the whole screen (question, options and Next together, no scrolling, nothing under the
    // dock). From lg it is the card on the page.
    <section className="relative overflow-hidden bg-surface max-lg:fixed max-lg:inset-0 max-lg:z-[60] max-lg:flex max-lg:flex-col lg:rounded-3xl lg:shadow-soft">
      <header className="flex shrink-0 items-center gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-5 lg:py-3">
        <button type="button" onClick={onBackToNotes} aria-label="Back to the notes" className="flex size-10 shrink-0 items-center justify-center rounded-full ring-1 ring-[#e5e9f0] hover:bg-[#f4f8f6] lg:hidden">
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <span className="text-[13px] font-semibold text-[#1e3a8a]">
          <span className="st-num">{at + 1}</span> / <span className="st-num">{total}</span>
        </span>
        <span className="ml-auto flex items-center gap-2">
          <QuestionLanguageToggle hasMl={questions.some((x) => x.ml)} />
          {timer && <span className="lg:hidden">{timer}</span>}
        </span>
      </header>
      <span className="block h-1 shrink-0 bg-[#ebeef4]" aria-hidden>
        <span className="block h-full bg-[#f2b705] transition-[width] duration-300" style={{ width: `${progress}%` }} />
      </span>

      {at === 0 && q.kind === 'blank' && (
        <p className="flex shrink-0 items-center gap-2 bg-[#fff2cc] px-4 py-2 text-xs font-semibold text-[#7a5d00] sm:px-5">
          <PencilLine className="size-3.5 shrink-0" aria-hidden /> Type the missing word in the gap. Small spelling slips are OK.
        </p>
      )}
      <div key={q.id} className="animate-in fade-in slide-in-from-right-4 px-4 py-4 duration-300 max-lg:min-h-0 max-lg:flex-1 max-lg:overflow-y-auto max-lg:overscroll-contain sm:px-6 sm:py-6">
        {q.kind === 'blank' ? (
          <BlankSentence
            text={q.text}
            value={String(answers[q.id] ?? '')}
            onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
            onEnter={next}
            enterHint={last ? 'done' : 'next'}
            disabled={busy}
          />
        ) : (
          <div lang={language === 'ml' && q.ml ? 'ml' : 'en'} className={cn(language === 'ml' && q.ml && 'ml')}>
            <p className="text-lg leading-snug font-semibold text-[#1a1f2b] sm:text-xl">{q.text}</p>
            <div className="mt-4 grid gap-2.5" role="radiogroup" aria-label={`Question ${at + 1}`}>
              {q.options.map((o, oi) => {
                const on = answers[q.id] === oi
                return (
                  <button
                    key={oi}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={busy}
                    onClick={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                    className={cn(
                      'flex min-h-[3.25rem] w-full items-center gap-3 rounded-[14px] border-2 px-3 py-2.5 text-left text-[15px] leading-snug font-bold transition-colors',
                      on ? 'border-[#1e3a8a] bg-[#e9eefa] text-[#1a1f2b]' : 'border-[#e5e9f0] bg-surface text-[#1a1f2b] hover:border-[#1e3a8a]/50',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-[30px] shrink-0 items-center justify-center rounded-full text-[12.5px] font-semibold ring-1',
                        on ? 'bg-[#1e3a8a] text-white ring-[#1e3a8a]' : 'bg-[#f4f8f6] text-[#1b3380] ring-[#e5e9f0]',
                      )}
                    >
                      {LETTERS[oi]}
                    </span>
                    <span className="min-w-0 flex-1">{o}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <footer className="flex shrink-0 items-center gap-2 border-t border-[#ebeef4] p-3 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4">
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => setAt(Math.max(0, at - 1))}
          disabled={at === 0 || busy}
          aria-label="Previous question"
          className="flex size-12 shrink-0 items-center justify-center rounded-full ring-1 ring-[#e5e9f0] hover:bg-[#f4f8f6] disabled:opacity-30"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        {last && firstEmpty < 0 ? (
          <button type="button" onMouseDown={keepFocus} onClick={() => void submit()} disabled={busy} aria-busy={busy} className="st-start !h-12 flex-1 !rounded-full disabled:!shadow-none disabled:[animation:none]">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" strokeWidth={3} aria-hidden />}
            {busy ? 'Saving…' : 'Save day'}
          </button>
        ) : !chosen ? (
          <button type="button" disabled className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-night text-sm font-semibold text-on-night opacity-40">
            Next question <ArrowRight className="size-4" aria-hidden />
          </button>
        ) : last ? (
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={next}
            className="inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-1 rounded-full bg-night px-3 text-sm font-bold text-on-night hover:opacity-90"
          >
            <span className="truncate">
              {answered} of {total} answered · go to {otherEmpty + 1}
            </span>
            <ArrowRight className="size-4 shrink-0" aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={next}
            className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-night text-sm font-semibold text-on-night hover:opacity-90"
          >
            Next question <ArrowRight className="size-4" aria-hidden />
          </button>
        )}
      </footer>
      {error && (
        <p role="alert" className="px-4 pb-3 text-center text-sm text-red-700">
          {error}
        </p>
      )}
      {busy && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface backdrop-blur-[2px]" role="status">
          <Loader2 className="size-8 animate-spin text-[#1e3a8a]" aria-hidden />
          <p className="text-sm font-bold text-[#1a1f2b]">Saving your day…</p>
        </div>
      )}
    </section>
  )
}

/** For the director: the question bank with its answers, as a student would meet the sentences. */
function BankPreview({ bank, editHref }: { bank: BankQuestion[]; editHref?: string }) {
  const [drawn, setDrawn] = useState(() => pickQuiz(bank))
  return (
    <section className="overflow-hidden rounded-3xl bg-surface shadow-soft">
      <header className="flex items-center gap-3 border-b border-[#ebeef4] px-4 py-3">
        <span className="text-[11px] font-semibold text-[#1e3a8a]">Preview · nothing is saved</span>
        <button
          type="button"
          onClick={() => setDrawn(pickQuiz(bank))}
          className="ml-auto inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-bold ring-1 ring-[#e5e9f0] hover:bg-[#f4f8f6]"
        >
          <RotateCcw className="size-3.5" aria-hidden /> New draw
        </button>
      </header>
      {drawn.length === 0 ? (
        <p className="p-5 text-sm text-[#606774]">No questions yet. Read the notes with the AI on Configure.</p>
      ) : (
        <ol className="space-y-2 p-3 sm:p-4">
          {drawn.map((q, i) => (
            <PreviewRow key={i} i={i} q={q} />
          ))}
        </ol>
      )}
      {editHref && (
        <div className="border-t border-[#ebeef4] p-3">
          <Link href={editHref} className="pill-btn pill-btn-yellow w-full justify-center">
            <PencilLine className="size-4" aria-hidden /> Edit on Configure
          </Link>
        </div>
      )}
    </section>
  )
}

/**
 * One day in three steps: READ the notes (one page at a time, with your name on them), tick off the KEY FACTS
 * one by one, then the QUICK CHECK: ten multiple-choice questions, one attempt, ending in "Save day". A clock
 * runs the whole time the day is on screen, from the moment the first page has loaded (never while something
 * is still loading), and stops at the save. Among the students who get every answer right, the three quickest
 * win gold, silver and bronze. Each step's next action sits in the bar pinned to the bottom of the screen.
 */
export function DayStudy(props: {
  dayNumber: number
  files: ViewerFile[]
  watermark: string
  keyFacts: string[]
  typedNotes: React.ReactNode
  myNotes: React.ReactNode
  quizSize: number
  isRead: boolean
  checkPassed: boolean
  /** Active seconds already on the clock (so it resumes), or the saved time once the day is saved. */
  initialSeconds: number
  backHref: string
  /** Where the day leads once saved (defaults to back to the board). */
  after?: Omit<DayAfter, 'backHref'>
  fastest: FastPerson[]
  /** The student already ticked off every key fact. */
  factsAcknowledged: boolean
  /** Once the day is saved: how it went. */
  saved?: {
    score: number
    total: number
    points: number | null
    medal: Medal | null
  } | null
  /** Once the day is saved: the questions as the student answered them, with the right answers. */
  savedReview?: ReviewItem[] | null
  /** A director looks the day over: no clock, nothing is saved, and the question bank shows its answers. */
  director?: boolean
  review?: BankQuestion[]
  editHref?: string
}) {
  const { dayNumber, files, keyFacts, director } = props
  const router = useRouter()
  const savedOnLoad = props.checkPassed || props.isRead
  const [saved, setSaved] = useState(savedOnLoad)
  const [step, setStepState] = useState<Step>('read')
  // Steps stay on the page once opened (only hidden), so going back to the notes keeps the answers typed so far.
  const [visited, setVisited] = useState<Record<Step, boolean>>({
    read: true,
    facts: false,
    quiz: false,
  })
  const setStep = (s: Step) => {
    setStepState(s)
    setVisited((v) => (v[s] ? v : { ...v, [s]: true }))
  }
  const alreadyRead = files.length === 0 || saved || Boolean(director) || props.factsAcknowledged
  const [reachedEnd, setReachedEnd] = useState(alreadyRead)
  const [notesReady, setNotesReady] = useState(files.length === 0)
  const [quizWaiting, setQuizWaiting] = useState(false)
  const [acked, setAcked] = useState<boolean[]>(() => keyFacts.map(() => props.factsAcknowledged || saved))
  const [factsDone, setFactsDone] = useState(props.factsAcknowledged || saved || keyFacts.length === 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const timed = !director && !saved
  // The clock waits for the first page of the notes, and for the questions to arrive and be marked.
  const waiting = !notesReady || (step === 'quiz' && quizWaiting)
  const { seconds, paused, flush } = useStudyClock({
    dayNumber,
    enabled: timed,
    hold: waiting,
    initialSeconds: props.initialSeconds,
  })
  const after: DayAfter = { backHref: props.backHref, nextHref: props.after?.nextHref ?? null, nextOpens: props.after?.nextOpens ?? null }

  useEffect(() => {
    if (!director && !props.checkPassed && !props.isRead)
      void fetch(`/api/smart-topics/days/${dayNumber}/open`, {
        method: 'POST',
      }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayNumber])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [step])

  const onReachedEnd = useCallback(() => setReachedEnd(true), [])
  const onFirstReady = useCallback(() => setNotesReady(true), [])
  const onQuizWaiting = useCallback((w: boolean) => setQuizWaiting(w), [])

  const hasQuiz = props.quizSize > 0 || Boolean(director)
  const done: Record<Step, boolean> = {
    read: reachedEnd && step !== 'read',
    facts: factsDone,
    quiz: saved,
  }
  const canGo = (s: Step) => director || saved || s === 'read' || (s === 'facts' && (reachedEnd || factsDone)) || (s === 'quiz' && factsDone && hasQuiz)
  /** Facts already ticked: the notes lead straight to the quick check. */
  const straightToQuiz = factsDone && hasQuiz && !saved && !director

  /** A day with no questions: ticking the facts (or reading) saves it. */
  async function saveWithoutQuiz() {
    setBusy(true)
    setError(null)
    await flush()
    const res = await fetch(`/api/smart-topics/days/${dayNumber}/read`, {
      method: 'POST',
    })
    setBusy(false)
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Something went wrong')
    setSaved(true)
    // No refresh straight after: it would cancel this move. The board is dynamic, so it arrives fresh anyway.
    router.push(props.backHref)
  }

  async function finishFacts() {
    if (director) return setStep('quiz')
    if (!hasQuiz) return saveWithoutQuiz()
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/smart-topics/days/${dayNumber}/facts`, {
      method: 'POST',
    })
    setBusy(false)
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Something went wrong')
    setFactsDone(true)
    setStep('quiz')
  }

  function leaveNotes() {
    void flush()
    if (saved && !director) return setStep(keyFacts.length > 0 ? 'facts' : 'quiz')
    if (straightToQuiz) return setStep('quiz')
    if (keyFacts.length > 0) return setStep('facts')
    if (hasQuiz) return setStep('quiz')
    void saveWithoutQuiz()
  }

  /** What the last page of the notes leads to. */
  const nextLabel = saved && !director ? (keyFacts.length > 0 ? 'Key facts' : 'My answers') : straightToQuiz || (keyFacts.length === 0 && hasQuiz) ? 'Quick check' : keyFacts.length > 0 ? 'Key facts' : 'Save day'

  // No clock on a day opened again after it was saved; right after saving, it shows stopped.
  const timer = director || savedOnLoad ? null : <MiniTimer seconds={seconds} paused={paused} stopped={saved} waiting={timed && waiting} />

  return (
    <div data-study className="space-y-4 pb-10 max-sm:space-y-2.5 max-sm:pb-0 sm:space-y-5">
      {saved && props.saved && (
        <div className="flex items-center gap-3 rounded-2xl bg-[#e9eefa] px-4 py-3 ring-1 ring-[#c5d0ee]">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#1e3a8a] text-white">
            <Check className="size-5" strokeWidth={3} aria-hidden />
          </span>
          <p className="min-w-0 flex-1 text-sm font-bold text-[#1b3380]">
            Saved · {props.saved.score} / {props.saved.total} right
            {props.saved.points !== null ? ` · ${props.saved.points} points` : ''}
          </p>
          {props.saved.medal && <MedalBadge medal={props.saved.medal} size="md" />}
        </div>
      )}

      <StepRail step={step} done={done} canGo={canGo} onGo={setStep} timer={timer} />

      <div hidden={step !== 'read'} className="space-y-4 sm:space-y-5">
        {files.length > 0 ? (
          <NotesViewer
            files={files}
            name={props.watermark}
            onReachedEnd={onReachedEnd}
            onFirstReady={onFirstReady}
            alreadyRead={alreadyRead}
            docked
            finish={{ label: nextLabel, onClick: leaveNotes, busy }}
          />
        ) : (
          <>
            <p className="rounded-3xl bg-surface p-6 text-sm text-[#606774] shadow-soft">The handwritten notes for this day are not uploaded yet.</p>
            <div className="sticky bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 lg:bottom-3">
              <button type="button" onClick={leaveNotes} disabled={busy} className="st-start !h-12 w-full !rounded-full shadow-[0_14px_34px_-14px_rgba(27,34,51,0.5)]">
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {nextLabel} <ArrowRight className="size-4" aria-hidden />
              </button>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="text-center text-sm text-red-700">
            {error}
          </p>
        )}
        {props.typedNotes}
        {props.myNotes}
        <Quickest people={props.fastest} />
      </div>

      {visited.facts && (
        <div hidden={step !== 'facts'}>
          <FactsStep
            facts={keyFacts}
            onBackToNotes={() => setStep('read')}
            timer={timer}
            acked={acked}
            onAck={(i) => setAcked((a) => a.map((v, k) => (k === i ? true : v)))}
            onContinue={saved || (factsDone && hasQuiz) ? () => setStep('quiz') : finishFacts}
            busy={busy}
            finalLabel={director || saved ? 'See the quick check' : factsDone && hasQuiz ? 'Go to the quick check' : hasQuiz ? 'Start the quick check' : 'Save day'}
            error={error}
          />
        </div>
      )}

      {visited.quiz && (
        <div hidden={step !== 'quiz'}>
          {director ? (
            <BankPreview bank={props.review ?? []} editHref={props.editHref} />
          ) : savedOnLoad ? (
            <div className="space-y-3">
              {props.savedReview && props.savedReview.length > 0 ? (
                <QuizReport dayNumber={dayNumber} items={props.savedReview} />
              ) : (
                <div className="rounded-3xl bg-surface p-5 text-center shadow-soft">
                  <p className="text-lg font-semibold">This day is saved</p>
                  {props.saved && (
                    <p className="st-num mt-1 text-sm text-[#606774]">
                      You scored {props.saved.score} / {props.saved.total}
                    </p>
                  )}
                </div>
              )}
              <Link href={props.backHref} className="st-start flex w-full !h-11 justify-center !text-sm">
                Back to Smart Topics
              </Link>
            </div>
          ) : (
            <QuizStep dayNumber={dayNumber} beforeSubmit={() => flush()} onSaved={() => setSaved(true)} onBackToNotes={() => setStep('read')} onWaiting={onQuizWaiting} after={after} timer={timer} />
          )}
        </div>
      )}
    </div>
  )
}
