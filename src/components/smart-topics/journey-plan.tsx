'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, ChevronLeft, ChevronRight, Lock, NotebookPen, Timer, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { JourneyDay, JourneyExam } from '@/modules/mentorship/application/use-cases'
import { percent } from '@/modules/mentorship/application/use-cases'
import { formatStudyTime } from '@/modules/mentorship/domain/gamification'
import { PROGRAMME_DAYS, dateOfDay } from '@/modules/mentorship/domain/schedule'
import { formatDate } from './format'

const BLOCK = 10
const FIVE = 5

const pad = (n: number) => String(n).padStart(2, '0')

/** Smart Topics colours: periwinkle for done, rose for missed, gold for today, ink for text. */
export const ST = { done: '#5B6BC0', missed: '#E88A9A', today: '#f2b705', ink: '#14153b' } as const

interface Links {
  /** The calendar day, to tell "Today" from "Up next" (a catch-up day). */
  currentDay: number
  dayBase: string
  /** Added after the day number, e.g. '/edit' for the director's editor. */
  daySuffix: string
  examBase: string
  /** Added after the exam id, e.g. '?from=configure'. */
  examSuffix: string
  director: boolean
}

/** A finished day's record, shown on its card. */
export interface DayRecord {
  score: number | null
  total: number | null
  studySeconds: number | null
  notesSaved: boolean
}

function dotColour(state: JourneyDay['state'], selected: boolean) {
  if (state === 'read') return selected ? ST.today : ST.done
  if (state === 'today') return selected ? '#ffffff' : ST.today
  if (state === 'behind') return ST.missed
  return selected ? 'rgba(255,255,255,.22)' : 'var(--jk-track)'
}

/**
 * One day, compact: the number and a badge on top, the title (two lines at most), and one small line —
 * the score and time once done, "Open" today, "Catch up" when missed, the date it opens otherwise.
 */
function DayCard({ day, startsOn, links, record }: { day: JourneyDay; startsOn: string; links: Links; record?: DayRecord }) {
  const locked = day.state === 'locked'
  const isToday = day.state === 'today'
  const behind = day.state === 'behind'
  const waitingForSave = locked && day.dayNumber <= links.currentDay

  const badge =
    day.state === 'read' ? (
      <span className="flex size-6 items-center justify-center rounded-full bg-[#DDE2F6] text-[#3c4a9e]">
        <Check className="size-3" strokeWidth={3} aria-label="Done" />
      </span>
    ) : isToday ? (
      <span className="rounded-full bg-[#f2b705] px-2 py-0.5 text-[11px] font-extrabold text-[#14153b]">{day.dayNumber === links.currentDay ? 'Today' : 'Next'}</span>
    ) : behind && !links.director ? (
      <span className="rounded-full bg-[#FDECEE] px-2 py-0.5 text-[11px] font-extrabold text-[#8f2232]">Missed</span>
    ) : locked ? (
      <Lock className="size-3.5 text-[#C9CDDC]" aria-label="Not open yet" />
    ) : null

  let foot: React.ReactNode = null
  if (links.director && !locked) {
    foot = <span className={day.hasNotes ? 'text-[#8a8a9c]' : 'font-bold text-[#2757b8]'}>{day.hasNotes ? 'Notes ready' : 'No notes yet'}</span>
  } else if (day.state === 'read' && record) {
    foot = (
      <span className="flex items-center gap-2 text-[#8a8a9c]">
        {record.score !== null && record.total !== null && (
          <span className="st-num font-bold text-[#14153b]">
            {record.score}/{record.total}
          </span>
        )}
        {record.studySeconds !== null && (
          <span className="hidden items-center gap-0.5 sm:inline-flex">
            <Timer className="size-3" aria-hidden />
            <span className="st-num">{formatStudyTime(record.studySeconds)}</span>
          </span>
        )}
        {record.notesSaved && <NotebookPen className="size-3 text-[#5B6BC0]" aria-label="Your notes are saved" />}
      </span>
    )
  } else if (isToday) {
    foot = <span className="font-extrabold text-[#f2b705]">Open ›</span>
  } else if (behind) {
    foot = <span className="font-extrabold text-[#b3263a]">Catch up ›</span>
  } else if (locked) {
    foot = <span className="text-[#8a8a9c]">{waitingForSave ? `After day ${day.dayNumber - 1}` : formatDate(dateOfDay(startsOn, day.dayNumber))}</span>
  }

  const title = locked ? 'Not open yet' : (day.title ?? (links.director ? 'No topic yet' : 'Topic coming soon'))
  const cls = cn(
    // A cell of the grid — three across on phones, so every day shows without swiping.
    'flex min-h-[6rem] min-w-0 flex-col rounded-2xl px-2.5 py-2.5 transition sm:min-h-[6.75rem] sm:p-3.5',
    day.state === 'read' && 'bg-white ring-1 ring-[#E6E8F0] hover:ring-[#5B6BC0]/50',
    isToday && 'bg-[#14153b] text-white shadow-[0_10px_20px_-12px_rgba(20,21,59,.6)]',
    behind && 'bg-white ring-[1.5px] ring-[#E88A9A]',
    locked && 'border border-dashed border-[#D6D9E4] text-[#8a8a9c]',
  )
  const body = (
    <>
      <span className="flex items-center justify-between gap-1">
        <span className={cn('st-num text-[18px] leading-none font-extrabold sm:text-[21px]', isToday && 'text-[#f2b705]', locked && 'text-[#C9CDDC]')}>{pad(day.dayNumber)}</span>
        {badge}
      </span>
      <span className={cn('mt-2 line-clamp-2 text-[12.5px] leading-snug [overflow-wrap:anywhere] sm:text-[13.5px]', locked ? 'font-medium' : 'font-bold')} title={title}>
        {title}
      </span>
      {foot && <span className="mt-auto block truncate overflow-hidden pt-2 text-[11.5px] sm:text-[12px]">{foot}</span>}
    </>
  )
  if (locked) return <div className={cls}>{body}</div>
  return (
    <Link href={`${links.dayBase}/${day.dayNumber}${links.daySuffix}`} className={cls} data-today={isToday || undefined}>
      {body}
    </Link>
  )
}

const EXAM_LOOK = {
  window: { name: 'Exam', tile: 'bg-[linear-gradient(150deg,#2a2c66,#14153b)] text-white', chip: 'bg-white/15 text-white' },
  mega: { name: 'Mega exam', tile: 'bg-[linear-gradient(150deg,#ffd75a,#f2b705_55%,#d99a00)] text-[#14153b]', chip: 'bg-[#14153b] text-[#f2b705]' },
  final: { name: 'Final exam', tile: 'bg-[linear-gradient(150deg,#7a5ce0,#4b2f9a)] text-white', chip: 'bg-[#f2b705] text-[#14153b]' },
} as const

/**
 * An exam as a ticket: its own colour (navy for the five-day exam, gold for a mega exam, violet for the
 * final), a perforated edge, what it covers, and its state — a score ring once taken, "open, n days
 * left", "opens <date>" or missed.
 */
/** What an exam says about itself, and where it opens (null while it can't be opened). */
function examStatus(exam: JourneyExam, startsOn: string, links: Links): { state: string; href: string | null; open: boolean } {
  const href = `${links.examBase}/${exam.examId}${links.examSuffix}`
  const open = exam.state === 'open' && !links.director
  if (links.director) return { state: `${exam.questionCount} questions · edit`, href, open }
  if (exam.state === 'open') return { state: `Open · ${exam.daysLeft} ${exam.daysLeft === 1 ? 'day' : 'days'} left`, href, open }
  if (exam.state === 'taken') return { state: 'See mistakes ›', href, open }
  if (exam.state === 'missed') return { state: 'Missed', href: null, open }
  return { state: `Opens ${formatDate(dateOfDay(startsOn, exam.slot.dayNumber))}`, href: null, open }
}

function ExamTicket({ exam, startsOn, links }: { exam: JourneyExam; startsOn: string; links: Links }) {
  const look = EXAM_LOOK[exam.slot.kind]
  const pct = exam.attempt ? percent(exam.attempt.score, exam.attempt.total) : null
  const { state, href, open } = examStatus(exam, startsOn, links)
  const body = (
    <>
      {/* the perforation */}
      <span aria-hidden className="absolute top-1/2 -left-[7px] size-3.5 -translate-y-1/2 rounded-full bg-[#EEF0F5]" />
      <span aria-hidden className="absolute top-1/2 -right-[7px] size-3.5 -translate-y-1/2 rounded-full bg-[#EEF0F5]" />
      <span className="flex flex-wrap items-center justify-between gap-1.5">
        <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold tracking-wide uppercase sm:px-2.5 sm:py-1 sm:text-[11px]', look.chip)}>
          <Trophy className="hidden size-3 sm:block" aria-hidden /> {look.name}
        </span>
        {pct !== null && <span className="st-num text-[16px] font-extrabold sm:text-[18px]">{pct}%</span>}
      </span>
      <span className="mt-2 text-[13px] leading-snug font-bold sm:text-[14px]">
        Days {exam.slot.coversFrom}–{exam.slot.coversTo}
      </span>
      <span className={cn('mt-auto pt-2 text-[11.5px] leading-snug font-bold sm:text-[12px]', open ? 'text-[#f2b705]' : 'opacity-75')}>{state}</span>
    </>
  )
  const cls = cn(
    'relative flex h-full min-h-[6rem] min-w-0 flex-col overflow-visible rounded-2xl px-2.5 py-2.5 sm:min-h-[6.75rem] sm:px-3.5 sm:py-3.5',
    look.tile,
    exam.state === 'locked' && !links.director && 'opacity-60',
    exam.state === 'missed' && !links.director && 'opacity-60 grayscale',
    open && 'ring-2 ring-[#f2b705] ring-offset-2 ring-offset-[#EEF0F5]',
  )
  return href ? (
    <Link href={href} className={cn(cls, 'transition hover:-translate-y-0.5')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/**
 * Phones: one day as a small square — the number and one word (Today, Missed, the score, the date) —
 * five to a row, so ten days take two short rows. The full card is one tap away.
 */
function DayTile({ day, startsOn, links, record }: { day: JourneyDay; startsOn: string; links: Links; record?: DayRecord }) {
  const locked = day.state === 'locked'
  const isToday = day.state === 'today'
  const behind = day.state === 'behind' && !links.director
  const done = day.state === 'read'
  let word: React.ReactNode
  if (isToday) word = day.dayNumber === links.currentDay ? 'Today' : 'Next'
  else if (links.director && !locked) word = day.hasNotes ? 'Notes' : 'Empty'
  else if (done) word = record?.score != null && record.total != null ? `${record.score}/${record.total}` : <Check className="size-3.5" strokeWidth={3} aria-label="Done" />
  else if (behind) word = 'Missed'
  else if (locked) word = day.dayNumber <= links.currentDay ? <Lock className="size-3" aria-label="Not open yet" /> : formatDate(dateOfDay(startsOn, day.dayNumber)).replace(/^\w+,?\s*/, '')
  const cls = cn(
    'flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl transition',
    done && !links.director && 'bg-[#5B6BC0] text-white',
    (links.director ? !isToday && !locked : false) && 'bg-white ring-1 ring-[#E6E8F0]',
    isToday && 'bg-[#14153b] text-white ring-2 ring-[#f2b705]',
    behind && 'bg-white ring-[1.5px] ring-[#E88A9A]',
    locked && 'border border-dashed border-[#D6D9E4] text-[#8a8a9c]',
    links.director && !isToday && !locked && !day.hasNotes && 'text-[#8a8a9c]',
  )
  const body = (
    <>
      <span className={cn('st-num text-[17px] leading-none font-extrabold', isToday && 'text-[#f2b705]', locked && 'text-[#C9CDDC]')}>{day.dayNumber}</span>
      <span className={cn('st-num flex h-3 items-center text-[10px] leading-none font-bold', behind && 'text-[#b3263a]', links.director && day.hasNotes && !isToday && 'text-[#5B6BC0]')}>{word}</span>
    </>
  )
  const label = `Day ${day.dayNumber}${day.title && !locked ? ` · ${day.title}` : ''}`
  if (locked) return <div className={cls} title={label}>{body}</div>
  return (
    <Link href={`${links.dayBase}/${day.dayNumber}${links.daySuffix}`} className={cls} title={label} aria-label={label}>
      {body}
    </Link>
  )
}

/** Phones: the exam after five days as one slim bar under them. */
function ExamBar({ exam, startsOn, links }: { exam: JourneyExam; startsOn: string; links: Links }) {
  const look = EXAM_LOOK[exam.slot.kind]
  const pct = exam.attempt ? percent(exam.attempt.score, exam.attempt.total) : null
  const { state, href, open } = examStatus(exam, startsOn, links)
  const cls = cn(
    'flex h-10 min-w-0 items-center gap-2 rounded-xl px-2.5 text-[12px] font-bold',
    look.tile,
    exam.state === 'locked' && !links.director && 'opacity-60',
    exam.state === 'missed' && !links.director && 'opacity-60 grayscale',
    open && 'ring-2 ring-[#f2b705]',
  )
  const body = (
    <>
      <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold tracking-wide uppercase', look.chip)}>{look.name}</span>
      <span className="st-num shrink-0">
        Days {exam.slot.coversFrom}–{exam.slot.coversTo}
      </span>
      <span className={cn('ml-auto truncate text-right', open ? 'text-[#f2b705]' : 'opacity-80')}>{pct !== null ? `${pct}% · ${state}` : state}</span>
    </>
  )
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/**
 * The 90 days, ten at a time. The picker shows every block with a dot per day, so the whole programme
 * reads at a glance; the sheet shows the chosen ten as two rows of five days, each row ending in the
 * exam that closes those five days. It opens on the block you're in.
 */
export function JourneyPlan({
  days,
  exams,
  currentDay,
  startsOn,
  dayBase,
  examBase,
  director = false,
  daySuffix = '',
  examSuffix = '',
  records = {},
}: {
  days: JourneyDay[]
  exams: JourneyExam[]
  currentDay: number
  startsOn: string
  dayBase: string
  examBase: string
  director?: boolean
  daySuffix?: string
  examSuffix?: string
  /** Per-day records for finished days (student view), keyed by day number. */
  records?: Record<number, DayRecord>
}) {
  const links: Links = { currentDay, dayBase, daySuffix, examBase, examSuffix, director }
  const blocks = Math.ceil(PROGRAMME_DAYS / BLOCK)
  const [block, setBlock] = useState(() => Math.min(blocks - 1, Math.max(0, Math.floor((currentDay - 1) / BLOCK))))
  const first = block * BLOCK + 1
  const examAfter = new Map(exams.map((e) => [e.slot.dayNumber, e]))
  const rows = [0, 1].map((r) => days.filter((d) => d.dayNumber >= first + r * FIVE && d.dayNumber < first + (r + 1) * FIVE))

  return (
    <div className="space-y-3">
      {/* Phones: one row — previous, these ten days with a dot each, next. */}
      <div className="flex items-center gap-2 sm:hidden">
        <button type="button" onClick={() => setBlock((b) => Math.max(0, b - 1))} disabled={block === 0} aria-label="Previous ten days" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white ring-1 ring-[#E6E8F0] disabled:opacity-30">
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <div className="min-w-0 flex-1 rounded-xl bg-[#14153b] px-3 py-1.5 text-white">
          <span className="st-num flex items-baseline justify-between text-[13px] font-extrabold">
            <span>
              Days {first}–{Math.min(PROGRAMME_DAYS, first + BLOCK - 1)}
            </span>
            <span className="text-[11px] font-bold opacity-60">
              {block + 1} of {blocks}
            </span>
          </span>
          <span className="mt-1 flex gap-[2px]" aria-hidden>
            {days
              .filter((d) => d.dayNumber >= first && d.dayNumber < first + BLOCK)
              .map((d) => (
                <span key={d.dayNumber} className="h-1.5 flex-1 rounded-full" style={{ background: dotColour(d.state, true) }} />
              ))}
          </span>
        </div>
        <button type="button" onClick={() => setBlock((b) => Math.min(blocks - 1, b + 1))} disabled={block === blocks - 1} aria-label="Next ten days" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white ring-1 ring-[#E6E8F0] disabled:opacity-30">
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>
      <div className="space-y-2 sm:hidden">
        {rows.map((row, r) => {
          const ex = row.length ? examAfter.get(row[row.length - 1].dayNumber) : undefined
          return (
            <div key={r} className="space-y-1.5">
              <div className="grid grid-cols-5 gap-1.5">
                {row.map((d) => (
                  <DayTile key={d.dayNumber} day={d} startsOn={startsOn} links={links} record={records[d.dayNumber]} />
                ))}
              </div>
              {ex && <ExamBar exam={ex} startsOn={startsOn} links={links} />}
            </div>
          )
        })}
      </div>

      <div className="hidden gap-1.5 sm:grid sm:grid-cols-9" role="tablist" aria-label="Choose ten days">
        {Array.from({ length: blocks }, (_, b) => {
          const from = b * BLOCK + 1
          const to = Math.min(PROGRAMME_DAYS, from + BLOCK - 1)
          const inBlock = days.filter((d) => d.dayNumber >= from && d.dayNumber <= to)
          const done = inBlock.filter((d) => d.state === 'read').length
          const selected = b === block
          return (
            <button
              key={b}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setBlock(b)}
              className={cn('min-w-0 rounded-xl px-2.5 py-2 text-left transition', selected ? 'bg-[#14153b] text-white' : 'bg-white text-[#14153b] ring-1 ring-[#E6E8F0] hover:ring-[#5B6BC0]/50')}
            >
              <span className="st-num flex items-baseline justify-between gap-1 text-[12.5px] font-extrabold">
                <span>
                  {from}–{to}
                </span>
                {!director && done > 0 && <span className="opacity-60">{done}</span>}
              </span>
              <span className="mt-1.5 flex gap-[2px]" aria-hidden>
                {inBlock.map((d) => (
                  <span key={d.dayNumber} className="h-1.5 flex-1 rounded-full" style={{ background: dotColour(d.state, selected) }} />
                ))}
              </span>
            </button>
          )
        })}
      </div>

      <div role="tabpanel" className="hidden space-y-3 sm:block">
        {rows.map((row, r) => {
          const ex = row.length ? examAfter.get(row[row.length - 1].dayNumber) : undefined
          return (
            // Five days and the exam that closes them: three across (two rows, the exam in the last cell)
            // up to lg, then one row of six.
            <div key={r} className="grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,1.15fr)]">
              {row.map((d) => (
                <DayCard key={d.dayNumber} day={d} startsOn={startsOn} links={links} record={records[d.dayNumber]} />
              ))}
              {ex && (
                <div className="min-w-0">
                  <ExamTicket exam={ex} startsOn={startsOn} links={links} />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
