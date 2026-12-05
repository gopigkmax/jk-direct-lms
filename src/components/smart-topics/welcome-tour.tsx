'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { ArrowRight, Check, ChevronLeft, Expand, Flame, Lightbulb, Pause, Play, PlayCircle, RotateCcw, Trophy, Upload, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { APP_CONFIG } from '@/app-config'
import { PASS_POINTS, RIGHT_POINTS, SPEED_BONUS_BY_RANK, UPLOAD_POINTS, WRONG_PENALTY } from '@/modules/mentorship/domain/gamification'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'

const BUDDY = 'Appu'
/** Typing speed of the buddy's line, and how long a slide stays after it is typed. */
const CHAR_MS = 26
const LINGER_MS = 4000

/** The study buddy: a cartoon student who bobs, blinks, waves, and moves their mouth while talking. */
function Buddy({ talking, className }: { talking: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 120 150" className={cn('tour-buddy', className)} aria-hidden>
      {/* shadow */}
      <ellipse cx="60" cy="145" rx="30" ry="4" fill="#14153b" opacity="0.18" />
      {/* bag strap + body */}
      <path d="M30 140c0-26 12-40 30-40s30 14 30 40z" fill="#5B6BC0" />
      <path d="M48 102l12 12 12-12" fill="none" stroke="#f2b705" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M38 108l40 32" stroke="#14153b" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
      {/* book in the left hand */}
      <g transform="translate(14 112) rotate(-12)">
        <rect width="22" height="17" rx="2" fill="#f2b705" />
        <rect x="10" width="2" height="17" fill="#c98f00" />
      </g>
      {/* waving right arm */}
      <g className="tour-wave">
        <path d="M86 112c10-6 16-16 18-30" fill="none" stroke="#5B6BC0" strokeWidth="10" strokeLinecap="round" />
        <circle cx="104" cy="78" r="7" fill="#F2C9A0" />
      </g>
      {/* neck + head */}
      <rect x="53" y="88" width="14" height="14" rx="5" fill="#E6B48A" />
      <circle cx="60" cy="62" r="30" fill="#F2C9A0" />
      {/* hair */}
      <path d="M30 60c-2-22 14-34 31-34 18 0 31 11 30 31-6-9-16-14-27-15 3 4 4 8 3 12-8-8-22-10-37 6z" fill="#2b1d16" />
      {/* ears */}
      <circle cx="30" cy="64" r="5" fill="#E6B48A" />
      <circle cx="90" cy="64" r="5" fill="#E6B48A" />
      {/* eyes */}
      <g className="tour-blink">
        <ellipse cx="48" cy="64" rx="4" ry="5" fill="#14153b" />
        <ellipse cx="72" cy="64" rx="4" ry="5" fill="#14153b" />
        <circle cx="49.5" cy="62" r="1.4" fill="#fff" />
        <circle cx="73.5" cy="62" r="1.4" fill="#fff" />
      </g>
      {/* cheeks */}
      <circle cx="41" cy="74" r="4.5" fill="#E88A9A" opacity="0.55" />
      <circle cx="79" cy="74" r="4.5" fill="#E88A9A" opacity="0.55" />
      {/* mouth: open and moving while talking, a smile otherwise */}
      {talking ? (
        <ellipse className="tour-talk" cx="60" cy="78" rx="6" ry="5" fill="#8a2e3a" />
      ) : (
        <path d="M51 76q9 8 18 0" fill="none" stroke="#8a2e3a" strokeWidth="3" strokeLinecap="round" />
      )}
    </svg>
  )
}

// ── the pictures, one per slide ───────────────────────────────────────────────

const tile = 'rounded-2xl bg-white shadow-[0_12px_30px_-16px_rgba(20,21,59,0.45)] ring-1 ring-[#E6E8F0]'

function ArtDays() {
  return (
    <div className={cn(tile, 'p-4')}>
      <div className="flex items-baseline justify-between">
        <span className="st-num text-5xl font-black text-[#14153b]">{PROGRAMME_DAYS}</span>
        <span className="text-xs font-black tracking-[0.14em] text-[#5B6BC0] uppercase">days · 1 topic each</span>
      </div>
      <div className="mt-3 flex items-end gap-[3px]">
        {Array.from({ length: 30 }, (_, i) => (
          <span
            key={i}
            className={cn('tour-in block flex-1 rounded-full', i === 0 ? 'h-7 bg-[#f2b705]' : i % 5 === 4 ? 'h-5 bg-[#14153b]' : 'h-3.5 bg-[#C9D0EE]')}
            style={{ ['--d' as string]: i * 0.25 }}
          />
        ))}
      </div>
      <p className="mt-2 text-[11px] font-semibold text-[#5f6178]">Gold is today · navy bars are exams</p>
    </div>
  )
}

function ArtSteps() {
  const steps = [
    { n: 1, t: 'Notes', sub: 'Read every page' },
    { n: 2, t: 'Key facts', sub: 'Tick each one' },
    { n: 3, t: 'Quick check', sub: '10 questions' },
  ]
  return (
    <div className="grid grid-cols-3 gap-2">
      {steps.map((s, i) => (
        <div key={s.n} className={cn(tile, 'tour-in p-3 text-center')} style={{ ['--d' as string]: i * 2 }}>
          <span className="mx-auto flex size-9 items-center justify-center rounded-full bg-[#14153b] text-sm font-black text-[#f2b705]">{s.n}</span>
          <p className="mt-2 text-sm leading-tight font-extrabold text-[#14153b]">{s.t}</p>
          <p className="mt-0.5 text-[11px] text-[#5f6178]">{s.sub}</p>
        </div>
      ))}
    </div>
  )
}

function ArtNotes() {
  return (
    <div className={cn(tile, 'relative overflow-hidden p-3')}>
      <div className="space-y-1.5">
        <span className="block h-3 w-2/3 rounded bg-[#14153b]/80" />
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className={cn('flex gap-1.5', i < 2 && 'opacity-100')}>
            <span className={cn('block h-2 flex-1 rounded', i % 3 === 0 ? 'bg-[#f2b705]/70' : 'bg-[#E3E6EF]')} />
            <span className="block h-2 flex-1 rounded bg-[#E3E6EF]" />
            <span className="block h-2 flex-[1.4] rounded bg-[#E3E6EF]" />
          </span>
        ))}
      </div>
      <span className="tour-float absolute top-8 left-[40%] flex size-20 items-center justify-center rounded-full bg-white/70 ring-4 ring-[#5B6BC0] backdrop-blur-[1px]">
        <span className="text-[11px] font-black text-[#14153b]">Pinch to zoom</span>
      </span>
      <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-[#14153b] px-2.5 py-1 text-[10px] font-bold text-white">
        <Expand className="size-3" aria-hidden /> Full screen
      </span>
      <span className="absolute right-0 bottom-2 left-0 text-center text-[11px] font-semibold text-[#14153b]/20">Your Name · Your Name · Your Name</span>
    </div>
  )
}

function ArtFacts({ tick }: { tick: number }) {
  const facts = ['A week has 7 days', 'The sun rises in the east', 'Water boils at 100 °C']
  return (
    <div className={cn(tile, 'overflow-hidden')}>
      <div className="flex items-center gap-2 bg-[#14153b] px-3 py-2.5 text-white">
        <span className="flex size-7 items-center justify-center rounded-lg bg-[#f2b705] text-[#14153b]">
          <Lightbulb className="size-4" aria-hidden />
        </span>
        <span className="text-sm font-extrabold">Must remember</span>
        <span className="st-num ml-auto text-xs font-black text-[#f2b705]">{Math.min(tick, 3)}/3</span>
      </div>
      <ul className="space-y-1.5 p-2.5">
        {facts.map((f, i) => {
          const on = tick > i
          return (
            <li key={f} className={cn('flex items-center gap-2 rounded-lg p-2 text-[13px] font-semibold ring-1 transition', on ? 'bg-[#EEF0F8] ring-[#5B6BC0]/40' : 'ring-[#E6E8F0]')}>
              <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black', on ? 'bg-[#5B6BC0] text-white' : 'bg-[#F7F8FB] text-[#3c4a9e]')}>
                {on ? <Check className="size-3.5 animate-[st-pop_0.3s_ease-out]" strokeWidth={3} aria-hidden /> : i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-[#14153b]">{f}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** The quick check as an example: a question and four options; after a moment the right one is picked. */
function ArtQuiz({ picked }: { picked: boolean }) {
  const options = ['Five', 'Six', 'Seven', 'Eight']
  return (
    <div className={cn(tile, 'p-4')}>
      <p className="text-[11px] font-black tracking-[0.12em] text-[#5B6BC0] uppercase">Example · 1 / 10</p>
      <p className="mt-1.5 text-[16px] leading-snug font-extrabold text-[#14153b]">How many days does a week have?</p>
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        {options.map((o, i) => {
          const on = picked && i === 2
          return (
            <span key={o} className={cn('flex items-center gap-2 rounded-xl border-2 px-2 py-1.5 text-sm font-bold transition-colors', on ? 'border-[#5B6BC0] bg-[#EEF0F8]' : 'border-[#E6E8F0]')}>
              <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black', on ? 'bg-[#5B6BC0] text-white' : 'bg-[#F7F8FB] text-[#3c4a9e]')}>{'ABCD'[i]}</span>
              {o}
            </span>
          )
        })}
      </div>
      <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
        <Check className="size-3.5" strokeWidth={3} aria-hidden /> 6 of 10 right saves the day
      </p>
    </div>
  )
}

function ArtPoints() {
  const chips = [
    { v: `+${PASS_POINTS}`, t: 'for the day', c: 'bg-[#14153b] text-[#f2b705]' },
    { v: `+${RIGHT_POINTS}`, t: 'each right answer', c: 'bg-emerald-600 text-white' },
    { v: `−${WRONG_PENALTY}`, t: 'each wrong answer', c: 'bg-[#e0533d] text-white' },
    { v: `+${UPLOAD_POINTS}`, t: 'your own notes', c: 'bg-[#5B6BC0] text-white' },
  ]
  return (
    <div className="grid grid-cols-2 gap-2">
      {chips.map((x, i) => (
        <div key={x.t} className={cn(tile, 'tour-in flex items-center gap-2.5 p-3')} style={{ ['--d' as string]: i * 1.5 }}>
          <span className={cn('st-num flex h-10 min-w-12 items-center justify-center rounded-xl px-2 text-lg font-black', x.c)}>{x.v}</span>
          <span className="text-xs leading-tight font-bold text-[#14153b]">{x.t}</span>
        </div>
      ))}
    </div>
  )
}

function ArtStreak() {
  return (
    <div className={cn(tile, 'flex items-center gap-4 p-4')}>
      <span className="tour-float flex size-16 shrink-0 items-center justify-center rounded-2xl bg-[#FFF1E8]">
        <Flame className="size-9 fill-[#f2b705] text-[#e0533d]" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="st-num text-2xl font-black text-[#14153b]">7 days in a row</p>
        <div className="mt-2 flex gap-1.5">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className="tour-in flex size-7 items-center justify-center rounded-full bg-[#f2b705] text-[11px] font-black text-[#14153b]" style={{ ['--d' as string]: i }}>
              {i + 1}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

function ArtPodium() {
  const places = [
    { p: 2, h: 'h-16', c: 'from-[#f4f6fa] to-[#9aa1b3]', pts: SPEED_BONUS_BY_RANK[1] },
    { p: 1, h: 'h-24', c: 'from-[#ffe17a] to-[#c98f00]', pts: SPEED_BONUS_BY_RANK[0] },
    { p: 3, h: 'h-12', c: 'from-[#f1c39c] to-[#9a5f33]', pts: SPEED_BONUS_BY_RANK[2] },
  ]
  return (
    <div className={cn(tile, 'p-4')}>
      <div className="flex items-end justify-center gap-2">
        {places.map((x, i) => (
          <div key={x.p} className="tour-in flex w-20 flex-col items-center" style={{ ['--d' as string]: i * 2 }}>
            <span className="st-num mb-1 text-xs font-black text-[#14153b]">+{x.pts}</span>
            <span className={cn('flex w-full items-start justify-center rounded-t-xl bg-gradient-to-b pt-2 text-xl font-black text-[#14153b]', x.h, x.c)}>{x.p}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] font-bold text-[#5f6178]">
        <Trophy className="size-3.5 text-[#f2b705]" aria-hidden /> Only a full score races for a medal
      </p>
    </div>
  )
}

function ArtLeaderboard() {
  const rows = [
    { n: 'Anu', p: 182, w: '90%' },
    { n: 'You', p: 171, w: '84%', me: true },
    { n: 'Rahul', p: 150, w: '74%' },
  ]
  return (
    <div className={cn(tile, 'space-y-2 p-3')}>
      {rows.map((r, i) => (
        <div key={r.n} className={cn('tour-in flex items-center gap-2.5 rounded-xl p-2', r.me ? 'bg-[#FFF6DC] ring-1 ring-[#f2b705]/60' : 'bg-[#F7F8FB]')} style={{ ['--d' as string]: i * 2 }}>
          <span className="st-num w-4 text-center text-sm font-black text-[#5f6178]">{i + 1}</span>
          <span className={cn('flex size-8 items-center justify-center rounded-full text-sm font-black', r.me ? 'bg-[#14153b] text-[#f2b705]' : 'bg-white text-[#14153b] ring-1 ring-[#E6E8F0]')}>{r.n[0]}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-extrabold text-[#14153b]">{r.n}</span>
            <span className="mt-1 block h-1.5 rounded-full bg-[#E6E8F0]">
              <span className={cn('block h-full rounded-full', r.me ? 'bg-[#f2b705]' : 'bg-[#5B6BC0]')} style={{ width: r.w }} />
            </span>
          </span>
          <span className="st-num text-sm font-black text-[#14153b]">{r.p}</span>
        </div>
      ))}
    </div>
  )
}

function ArtRevision() {
  return (
    <div className="grid grid-cols-[1fr_auto] gap-2">
      <div className={cn(tile, 'tour-in p-3')}>
        <p className="flex items-center gap-1.5 text-[11px] font-black tracking-[0.1em] text-[#5B6BC0] uppercase">
          <RotateCcw className="size-3.5" aria-hidden /> Revision
        </p>
        <p className="mt-1.5 text-[13px] leading-snug font-bold text-[#14153b]">
          The sun rises in the <span className="rounded bg-emerald-100 px-1 text-emerald-900">east</span>.
        </p>
        <p className="mt-1 text-[11px] font-bold text-emerald-700">✓ Right: it won’t come back</p>
      </div>
      <div className={cn(tile, 'tour-in flex w-24 flex-col items-center justify-center p-3 text-center')} style={{ ['--d' as string]: 2 }}>
        <span className="text-[10px] font-black tracking-[0.1em] text-[#5f6178] uppercase">Exam</span>
        <span className="st-num text-3xl leading-none font-black text-[#14153b]">5</span>
        <span className="text-[10px] font-bold text-[#5f6178]">after every 5 days</span>
      </div>
    </div>
  )
}

function ArtTips() {
  const dos = ['Study at the same time every day', 'Read every page slowly', 'Clear your Revision questions']
  const donts = ['Rush to beat the clock', 'Share screenshots of the notes', 'Leave missed days for later']
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className={cn(tile, 'tour-in p-3')}>
        <p className="text-xs font-black text-emerald-700 uppercase">Do</p>
        <ul className="mt-1.5 space-y-1.5">
          {dos.map((t) => (
            <li key={t} className="flex gap-1.5 text-[12px] leading-snug font-semibold text-[#14153b]">
              <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" strokeWidth={3} aria-hidden /> {t}
            </li>
          ))}
        </ul>
      </div>
      <div className={cn(tile, 'tour-in p-3')} style={{ ['--d' as string]: 2 }}>
        <p className="text-xs font-black text-[#e0533d] uppercase">Don’t</p>
        <ul className="mt-1.5 space-y-1.5">
          {donts.map((t) => (
            <li key={t} className="flex gap-1.5 text-[12px] leading-snug font-semibold text-[#14153b]">
              <X className="mt-0.5 size-3.5 shrink-0 text-[#e0533d]" strokeWidth={3} aria-hidden /> {t}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function ArtUpload() {
  return (
    <div className={cn(tile, 'flex items-center gap-3 p-4')}>
      <span className="tour-float flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[#EEF0F8] text-[#5B6BC0]">
        <Upload className="size-7" aria-hidden />
      </span>
      <div>
        <p className="text-sm font-extrabold text-[#14153b]">My notes</p>
        <p className="text-xs text-[#5f6178]">Photo or PDF of your own handwritten notes</p>
        <span className="st-num mt-1.5 inline-block rounded-full bg-[#5B6BC0] px-2.5 py-0.5 text-xs font-black text-white">+{UPLOAD_POINTS} points · once a day</span>
      </div>
    </div>
  )
}

interface Slide {
  say: string
  art: (t: { typed: number }) => React.ReactNode
}

const SLIDES: Slide[] = [
  { say: `Hi! I'm ${BUDDY}, your study buddy. Smart Topics is ${PROGRAMME_DAYS} days, one PSC topic a day. Let me show you around!`, art: () => <ArtDays /> },
  { say: 'Every day has three steps: read the notes, tick the key facts, then take a quick check of 10 questions.', art: () => <ArtSteps /> },
  { say: 'Read every page. Small print? Pinch, double-tap or tap Full screen. Your name is on every page, so keep the notes to yourself.', art: () => <ArtNotes /> },
  { say: 'Key facts are the must-remember points of the day. Tick each one once you really know it.', art: ({ typed }) => <ArtFacts tick={Math.floor(typed / 28)} /> },
  { say: 'In the quick check, pick one of four answers for each question. Get 6 of 10 right and the day is saved!', art: ({ typed }) => <ArtQuiz picked={typed > 40} /> },
  { say: `Every saved day earns points: ${PASS_POINTS} for the day, ${RIGHT_POINTS} for each right answer, minus ${WRONG_PENALTY} for each wrong one.`, art: () => <ArtPoints /> },
  { say: `Bonus! Upload a photo of your own handwritten notes for the day and get ${UPLOAD_POINTS} more points.`, art: () => <ArtUpload /> },
  { say: 'Come back every day to grow your streak. Miss a day and it starts again from zero, but missed days stay open to catch up.', art: () => <ArtStreak /> },
  { say: 'The speed run! Get all 5 right, and the three quickest win gold, silver and bronze. Only perfect scores count, so read carefully.', art: () => <ArtPodium /> },
  { say: 'All your points add up on the leaderboard. Climb past your classmates, one day at a time!', art: () => <ArtLeaderboard /> },
  { say: "Questions you miss come back in Revision until you get them right. And after every 5 days there's an exam on those topics.", art: () => <ArtRevision /> },
  { say: 'A few tips from me before you start.', art: () => <ArtTips /> },
  { say: "That's everything! Your topic for today is waiting. Let's go!", art: () => <ArtSteps /> },
]

const slideMs = (s: Slide) => s.say.length * CHAR_MS + LINGER_MS

/**
 * The first visit to Smart Topics opens a short guided tour: the study buddy walks through every part of the
 * programme (the three daily steps, points, streak, speed run, leaderboard, revision, exams, do's and don'ts),
 * one slide at a time. Slides play by themselves like stories; tap to skip ahead, hold to pause. It shows once
 * per person on this device; the "How it works" button replays it any time.
 */
const noSubscribe = () => () => {}

export function WelcomeTour({ personId, startHref, startLabel }: { personId: string; startHref: string; startLabel: string }) {
  const storage = `${APP_CONFIG.storageKey}.smart-topics.tour.v1.${personId}`
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const [typed, setTyped] = useState(0)
  const [paused, setPaused] = useState(false)
  // The portal needs document.body, so it renders only in the browser.
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false)
  const nextBtn = useRef<HTMLButtonElement>(null)
  const slide = SLIDES[at]
  const last = at === SLIDES.length - 1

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

  const go = useCallback((i: number) => {
    setAt(Math.max(0, Math.min(SLIDES.length - 1, i)))
    setTyped(0)
  }, [])

  // The buddy's line types out; then the slide lingers and moves on by itself (not past the last one).
  const sayLength = slide.say.length
  const end = sayLength + Math.round(LINGER_MS / CHAR_MS)
  useEffect(() => {
    if (!open) return
    // Paused: the line still finishes, so the bubble is never empty; only the move on waits.
    const stop = paused ? sayLength : end
    const id = window.setInterval(() => setTyped((t) => (t >= stop ? t : Math.min(stop, t + 1))), CHAR_MS)
    return () => window.clearInterval(id)
  }, [open, paused, end, sayLength])
  useEffect(() => {
    if (!open || typed < end || last) return
    const id = window.setTimeout(() => go(at + 1), 0)
    return () => window.clearTimeout(id)
  }, [open, typed, end, last, at, go])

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

  const talking = typed < slide.say.length
  const shown = slide.say.slice(0, typed)

  return (
    <>
      <button
        type="button"
        onClick={() => {
          go(0)
          setPaused(false)
          setOpen(true)
        }}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-bold text-[#14153b] shadow-sm ring-1 ring-[#E6E8F0] hover:bg-[#F7F8FB]"
      >
        <PlayCircle className="size-4 text-[#5B6BC0]" aria-hidden /> How it works
      </button>

      {mounted &&
        open &&
        createPortal(
          <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#0d0e26]/70 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Welcome to Smart Topics">
            <div className="relative flex h-[100svh] w-full flex-col overflow-hidden bg-gradient-to-b from-[#EEF0F8] via-[#F7F8FB] to-[#FFF6DC] sm:h-auto sm:max-h-[92svh] sm:max-w-lg sm:rounded-[2rem] sm:shadow-2xl">
              <span className="pointer-events-none absolute -top-20 -right-16 size-56 rounded-full bg-[#5B6BC0]/15" aria-hidden />
              <span className="pointer-events-none absolute top-40 -left-20 size-48 rounded-full bg-[#f2b705]/15" aria-hidden />

              {/* story bars */}
              <div className="relative flex gap-1 px-4 pt-[max(0.9rem,env(safe-area-inset-top))]">
                {SLIDES.map((s, i) => (
                  <button key={i} type="button" onClick={() => go(i)} aria-label={`Slide ${i + 1} of ${SLIDES.length}`} className="flex h-4 flex-1 items-center">
                    <span className="tour-bar block h-1 w-full overflow-hidden rounded-full bg-[#14153b]/12" data-paused={paused} style={{ ['--tour-ms' as string]: `${slideMs(s)}ms` }}>
                      {i < at ? (
                        <span className="block h-full w-full origin-left bg-[#14153b] !animate-none" />
                      ) : i === at ? (
                        <span key={`${at}-${open}`} className="block h-full w-full origin-left bg-[#14153b]" />
                      ) : null}
                    </span>
                  </button>
                ))}
              </div>

              <div className="relative flex items-center gap-2 px-4 pt-2">
                <span className="text-[11px] font-black tracking-[0.16em] text-[#5B6BC0] uppercase">Welcome to Smart Topics</span>
                <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play' : 'Pause'} className="ml-auto flex size-9 items-center justify-center rounded-full text-[#14153b] hover:bg-white/70">
                  {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
                </button>
                <button type="button" onClick={close} className="h-9 rounded-full px-3 text-sm font-bold text-[#5f6178] hover:bg-white/70">
                  Skip
                </button>
              </div>

              {/* the buddy and their line: tap to go on, hold to pause */}
              <div
                className="relative flex min-h-0 flex-1 flex-col justify-center gap-5 overflow-y-auto px-5 py-4"
                onPointerDown={() => setPaused(true)}
                onPointerUp={() => setPaused(false)}
                onPointerLeave={() => setPaused(false)}
              >
                <div className="flex items-end gap-3">
                  <Buddy talking={talking} className="h-32 w-28 shrink-0 sm:h-36 sm:w-32" />
                  <div className="relative mb-6 min-h-[7.5rem] flex-1 rounded-2xl rounded-bl-sm bg-white p-3.5 text-[15px] leading-snug font-semibold text-[#14153b] shadow-[0_12px_30px_-16px_rgba(20,21,59,0.45)] ring-1 ring-[#E6E8F0] sm:text-base">
                    <span className="mb-1 block text-[11px] font-black tracking-[0.12em] text-[#5B6BC0] uppercase">{BUDDY}</span>
                    <span className={cn(talking && 'tour-caret')} aria-live="polite">
                      {shown}
                    </span>
                    {/* keep the bubble its full size while typing */}
                    <span className="invisible block h-0 overflow-hidden" aria-hidden>
                      {slide.say}
                    </span>
                  </div>
                </div>
                <div key={at} className="tour-in">
                  {slide.art({ typed })}
                </div>
              </div>

              <div className="relative flex items-center gap-2 border-t border-[#14153b]/8 bg-white/70 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
                <button type="button" onClick={() => go(at - 1)} disabled={at === 0} aria-label="Previous" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-[#14153b] ring-1 ring-[#E6E8F0] disabled:opacity-30">
                  <ChevronLeft className="size-5" aria-hidden />
                </button>
                <span className="st-num w-12 text-center text-xs font-black text-[#5f6178]">
                  {at + 1}/{SLIDES.length}
                </span>
                {last ? (
                  <Link href={startHref} onClick={close} className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#f2b705] text-sm font-bold text-[#14153b] transition hover:brightness-105 active:scale-[0.98]">
                    {startLabel} <ArrowRight className="size-4" aria-hidden />
                  </Link>
                ) : (
                  <button ref={nextBtn} type="button" onClick={() => go(at + 1)} className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#14153b] text-sm font-bold text-white active:scale-[0.98]">
                    Next <ArrowRight className="size-4" aria-hidden />
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
