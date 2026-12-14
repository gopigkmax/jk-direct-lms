'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { ArrowRight, ChevronLeft, Pause, Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { APP_CONFIG } from '@/app-config'
import { PASS_POINTS, RIGHT_POINTS, SPEED_BONUS_BY_RANK, UPLOAD_POINTS, WRONG_PENALTY, passMark } from '@/modules/mentorship/domain/gamification'
import { QUIZ_SIZE } from '@/modules/mentorship/domain/quiz'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'
import { Messy, type MessyPose } from './messy'

/** How long a step stays before it moves on by itself. */
const STEP_MS = 7000

const box = 'rounded-[22px] bg-surface shadow-soft'

/** One line of a step: a coloured badge, what it is, and a few words. */
function Rows({ rows }: { rows: { badge: React.ReactNode; title: string; sub: string; tone?: 'tan' | 'deep' }[] }) {
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => (
        <div key={r.title} className={cn(box, 'flex items-center gap-3 px-3.5 py-2')}>
          <span
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-[14px] text-[15px] font-extrabold',
              r.tone === 'tan' ? 'bg-[var(--pc-tan)] text-[color:var(--pc-on-color)]' : r.tone === 'deep' ? 'bg-[var(--pc-deep)] text-white' : 'bg-[var(--pc-em)] text-white',
            )}
          >
            {r.badge}
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] leading-tight font-extrabold">{r.title}</span>
            <span className="block text-[12.5px] font-semibold text-fg-2">{r.sub}</span>
          </span>
        </div>
      ))}
    </div>
  )
}

function Days() {
  return (
    <div className={cn(box, 'flex flex-col gap-3 p-4')}>
      <p className="flex items-baseline gap-2.5">
        <span className="text-5xl font-extrabold tabular-nums">{PROGRAMME_DAYS}</span>
        <span className="text-[13px] font-bold text-fg-2">days · 1 topic each</span>
      </p>
      <div className="grid grid-cols-10 gap-[5px]" aria-hidden>
        {Array.from({ length: 30 }, (_, i) => (
          <span key={i} className={cn('h-7 rounded-[9px]', i === 0 ? 'bg-[var(--pc-tan)]' : i % 5 === 4 ? 'bg-[var(--pc-deep)]' : 'bg-[var(--jk-bar)]')} />
        ))}
      </div>
      <p className="text-xs font-bold text-fg-2">Orange is today · dark green is an exam</p>
    </div>
  )
}

function Notes() {
  return (
    <div className={cn(box, 'flex flex-col gap-2.5 p-3.5')}>
      <p className="flex gap-1.5 text-[12.5px] font-extrabold">
        <span className="rounded-full bg-[var(--pc-deep)] px-3.5 py-1.5 text-white">English</span>
        <span className="rounded-full bg-[var(--jk-lilac)] px-3.5 py-1.5">മലയാളം</span>
      </p>
      <div className="flex flex-col gap-2.5" aria-hidden>
        {[60, 96, 88, 72, 93, 80, 58].map((w, i) => (
          <span key={i} className={cn('h-2.5 rounded-md', i === 3 || i === 6 ? 'bg-[var(--jk-butter)]' : 'bg-[var(--jk-track)]')} style={{ width: `${w}%` }} />
        ))}
      </div>
      <p className="text-xs font-bold text-fg-2">Your name is on every page. Keep the notes to yourself.</p>
    </div>
  )
}

function Medals() {
  const places = [
    { place: 2, height: 'h-[74px]', colour: '#c9d3e6' },
    { place: 1, height: 'h-[108px]', colour: '#ffc53d' },
    { place: 3, height: 'h-14', colour: '#ffb893' },
  ]
  return (
    <div className="flex flex-col gap-2">
      <div className={cn(box, 'flex items-end justify-center gap-2.5 p-4')}>
        {places.map((p) => (
          <div key={p.place} className="flex w-[84px] flex-col items-center gap-1.5">
            <span className="text-[13px] font-extrabold">+{SPEED_BONUS_BY_RANK[p.place - 1]}</span>
            <span className={cn('flex w-full justify-center rounded-t-[14px] pt-2 text-[22px] font-extrabold text-[color:var(--pc-on-color)]', p.height)} style={{ background: p.colour }}>
              {p.place}
            </span>
          </div>
        ))}
      </div>
      <p className={cn(box, 'px-3.5 py-3 text-[13px] font-bold')}>Your points show on the class leaderboard.</p>
    </div>
  )
}

interface Step {
  pose: MessyPose
  title: string
  say: string
  art: React.ReactNode
}

const STEPS: Step[] = [
  { pose: 'wave', title: 'Hi, I’m Messy!', say: `Let’s do ${PROGRAMME_DAYS} days together, one PSC topic a day.`, art: <Days /> },
  { pose: 'book', title: 'Read the notes', say: 'English or Malayalam. Zoom in if the writing is small.', art: <Notes /> },
  {
    pose: 'point',
    title: 'Tick, then quiz',
    say: `Tick the key facts. Then answer ${QUIZ_SIZE} quick questions.`,
    art: (
      <Rows
        rows={[
          { badge: 1, title: 'Key facts', sub: 'Tick each one once you know it' },
          { badge: 2, title: 'Quick check', sub: `${QUIZ_SIZE} questions` },
          { badge: passMark(QUIZ_SIZE), title: `${passMark(QUIZ_SIZE)} right saves the day`, sub: 'Once saved, the quiz is closed', tone: 'tan' },
        ]}
      />
    ),
  },
  {
    pose: 'cheer',
    title: 'Collect points',
    say: 'Every saved day adds to your score and your streak.',
    art: (
      <Rows
        rows={[
          { badge: `+${PASS_POINTS}`, title: 'Finish the day', sub: 'Your daily points' },
          { badge: `+${RIGHT_POINTS}`, title: 'Each right answer', sub: `−${WRONG_PENALTY} for each wrong one` },
          { badge: `+${UPLOAD_POINTS}`, title: 'Add your own notes', sub: 'A photo or PDF, once a day' },
          { badge: 7, title: 'Days in a row', sub: 'Miss a day and the streak restarts', tone: 'tan' },
        ]}
      />
    ),
  },
  { pose: 'point', title: 'Race to the top', say: 'Get every answer right. The three quickest win medals.', art: <Medals /> },
  {
    pose: 'think',
    title: 'Missed one? No worry',
    say: 'It comes back in Revision until you get it right.',
    art: (
      <Rows
        rows={[
          { badge: '↻', title: 'Revision', sub: 'Questions you got wrong, again' },
          { badge: 5, title: 'Exam every 5 days', sub: 'One attempt, on those five topics', tone: 'deep' },
          { badge: '✓', title: 'Missed days stay open', sub: 'Catch up whenever you can', tone: 'tan' },
        ]}
      />
    ),
  },
  {
    pose: 'cheer',
    title: 'Ready? Let’s go!',
    say: 'Same time every day. About 20 minutes.',
    art: (
      <div className="rounded-[22px] bg-[var(--pc-deep)] p-4 text-white">
        <p className="text-xs font-extrabold text-[#ffc59a]">DAY 1 OF {PROGRAMME_DAYS}</p>
        <p className="mt-1 text-xl font-extrabold">Today’s topic is waiting</p>
        <p className="text-[13px] font-semibold text-white/80">Notes · Key facts · Quick check</p>
      </div>
    ),
  },
]

const noSubscribe = () => () => {}

/**
 * The welcome to Smart Topics: seven steps with Messy, shown on the first day, once per person on this
 * device. Steps move on by themselves like stories; hold to pause, or use Next and Back.
 */
export function WelcomeTour({ personId, startHref, startLabel }: { personId: string; startHref: string; startLabel: string }) {
  const storage = `${APP_CONFIG.storageKey}.smart-topics.tour.v1.${personId}`
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const [paused, setPaused] = useState(false)
  // The portal needs document.body, so it renders only in the browser.
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false)
  const nextBtn = useRef<HTMLButtonElement>(null)
  const step = STEPS[at]
  const last = at === STEPS.length - 1

  useEffect(() => {
    let seen = true
    try {
      seen = window.localStorage.getItem(storage) === '1'
    } catch {
      /* private mode: show it */
      seen = false
    }
    if (seen) return
    const id = window.setTimeout(() => setOpen(true), 500)
    return () => window.clearTimeout(id)
  }, [storage])

  const close = useCallback(() => {
    setOpen(false)
    try {
      window.localStorage.setItem(storage, '1')
    } catch {
      /* nothing to remember it in */
    }
  }, [storage])

  const go = useCallback((i: number) => setAt(Math.max(0, Math.min(STEPS.length - 1, i))), [])

  // Keys: arrows move, Escape closes, space pauses. The page behind stays still.
  useEffect(() => {
    if (!open) return
    nextBtn.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      if (e.key === 'ArrowRight') go(at + 1)
      if (e.key === 'ArrowLeft') go(at - 1)
      if (e.key === ' ') {
        e.preventDefault()
        setPaused((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, at, go, close])

  if (!mounted || !open) return null

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#0b1d17]/70 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Welcome to Smart Topics">
      <div
        className="relative flex h-[100svh] w-full flex-col gap-2.5 bg-[var(--jk-paper)] px-4 pt-[max(0.9rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] text-fg sm:h-[min(844px,92svh)] sm:max-w-[400px] sm:rounded-[2rem] sm:shadow-2xl"
        style={{ backgroundImage: 'linear-gradient(170deg, color-mix(in srgb, var(--pc-em) 12%, transparent), transparent 45%, color-mix(in srgb, var(--pc-tan) 14%, transparent))' }}
      >
        {/* story bars: the one playing moves to the next step when it fills */}
        <div className="flex gap-[5px]">
          {STEPS.map((s, i) => (
            <button key={s.title} type="button" onClick={() => go(i)} aria-label={`Step ${i + 1} of ${STEPS.length}`} className="flex h-4 flex-1 items-center">
              <span className="tour-bar block h-[5px] w-full overflow-hidden rounded-full bg-[var(--jk-track)]" data-paused={paused} style={{ ['--tour-ms' as string]: `${STEP_MS}ms` }}>
                {i < at || (i === at && last) ? (
                  <span className="block h-full w-full origin-left bg-[var(--pc-deep)] !animate-none" />
                ) : i === at ? (
                  <span key={at} onAnimationEnd={() => go(at + 1)} className="block h-full w-full origin-left bg-[var(--pc-deep)]" />
                ) : null}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <span className="text-xs font-extrabold">
            Step {at + 1} of {STEPS.length}
          </span>
          <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play' : 'Pause'} className="ml-auto flex size-10 items-center justify-center rounded-full hover:bg-surface">
            {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
          </button>
          <button type="button" onClick={close} className="h-10 rounded-full px-3 text-sm font-extrabold text-fg-2 hover:bg-surface">
            Skip
          </button>
        </div>

        {/* hold to pause */}
        <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto [scrollbar-width:none]" onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
          <div key={at} className="tour-in my-auto flex flex-col gap-3 py-1">
            <Messy pose={step.pose} className="mx-auto h-[clamp(5.5rem,21svh,13rem)] w-full shrink-0" />
            <div className={cn(box, 'px-4 py-3.5 text-center')} aria-live="polite">
              <h2 className="text-2xl leading-tight font-extrabold">{step.title}</h2>
              <p className="mt-1 text-[14.5px] leading-snug font-semibold text-fg-2">{step.say}</p>
            </div>
            {step.art}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {at > 0 && (
            <button type="button" onClick={() => go(at - 1)} aria-label="Previous step" className="flex size-[52px] shrink-0 items-center justify-center rounded-full bg-surface shadow-soft">
              <ChevronLeft className="size-5" aria-hidden />
            </button>
          )}
          {last ? (
            <Link href={startHref} onClick={close} className="inline-flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--pc-tan)] text-[15px] font-extrabold text-[color:var(--pc-on-color)] active:scale-[0.98]">
              {startLabel} <ArrowRight className="size-4" aria-hidden />
            </Link>
          ) : (
            <button ref={nextBtn} type="button" onClick={() => go(at + 1)} className="inline-flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--pc-deep)] text-[15px] font-extrabold text-white active:scale-[0.98]">
              Next <ArrowRight className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
