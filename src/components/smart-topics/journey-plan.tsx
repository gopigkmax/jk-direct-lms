'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Check, Lock, NotebookPen, Timer, Trophy } from 'lucide-react'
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
          <span className="inline-flex items-center gap-0.5">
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

  const title = locked ? 'Not open yet' : (day.title ?? 'Topic coming soon')
  const cls = cn(
    // Phones: a fixed-width tile in a swipeable row. From sm: a cell of the grid.
    'flex w-[8.25rem] shrink-0 snap-start flex-col rounded-2xl px-3 py-2.5 transition sm:w-auto sm:min-w-0 sm:shrink sm:min-h-[6.75rem] sm:p-3.5',
    day.state === 'read' && 'bg-white ring-1 ring-[#E6E8F0] hover:ring-[#5B6BC0]/50',
    isToday && 'bg-[#14153b] text-white shadow-[0_10px_20px_-12px_rgba(20,21,59,.6)]',
    behind && 'bg-white ring-[1.5px] ring-[#E88A9A]',
    locked && 'border border-dashed border-[#D6D9E4] text-[#8a8a9c]',
  )
  const body = (
    <>
      <span className="flex items-center justify-between gap-1">
        <span className={cn('st-num text-[21px] leading-none font-extrabold', isToday && 'text-[#f2b705]', locked && 'text-[#C9CDDC]')}>{pad(day.dayNumber)}</span>
        {badge}
      </span>
      <span className={cn('mt-2 line-clamp-2 text-[13.5px] leading-snug', locked ? 'font-medium' : 'font-bold')} title={title}>
        {title}
      </span>
      {foot && <span className="mt-auto block truncate pt-2 text-[12px]">{foot}</span>}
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
function ExamTicket({ exam, startsOn, links }: { exam: JourneyExam; startsOn: string; links: Links }) {
  const look = EXAM_LOOK[exam.slot.kind]
  const pct = exam.attempt ? percent(exam.attempt.score, exam.attempt.total) : null
  let state: React.ReactNode
  let href: string | null = `${links.examBase}/${exam.examId}${links.examSuffix}`
  if (links.director) state = `${exam.questionCount} questions · edit`
  else if (exam.state === 'open') state = `Open · ${exam.daysLeft} ${exam.daysLeft === 1 ? 'day' : 'days'} left`
  else if (exam.state === 'taken') state = 'See mistakes ›'
  else if (exam.state === 'missed') {
    state = 'Missed'
    href = null
  } else {
    state = `Opens ${formatDate(dateOfDay(startsOn, exam.slot.dayNumber))}`
    href = null
  }
  const open = exam.state === 'open' && !links.director
  const body = (
    <>
      {/* the perforation */}
      <span aria-hidden className="absolute top-1/2 -left-[7px] size-3.5 -translate-y-1/2 rounded-full bg-[#EEF0F5]" />
      <span aria-hidden className="absolute top-1/2 -right-[7px] size-3.5 -translate-y-1/2 rounded-full bg-[#EEF0F5]" />
      <span className="flex items-center justify-between gap-2">
        <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold tracking-wide uppercase', look.chip)}>
          <Trophy className="size-3" aria-hidden /> {look.name}
        </span>
        {pct !== null && <span className="st-num text-[18px] font-extrabold">{pct}%</span>}
      </span>
      <span className="mt-2 text-[14px] leading-snug font-bold">
        Days {exam.slot.coversFrom}–{exam.slot.coversTo}
      </span>
      <span className={cn('mt-auto pt-2 text-[12px] font-bold', open ? 'text-[#f2b705]' : 'opacity-75')}>{state}</span>
    </>
  )
  const cls = cn(
    'relative flex h-full min-w-0 flex-col overflow-visible rounded-2xl px-3.5 py-2.5 sm:min-h-[6.75rem] sm:py-3.5',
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
  const panel = useRef<HTMLDivElement>(null)
  // Phones: a row swipes sideways, so bring today's card into it (only the row moves, never the page).
  useEffect(() => {
    const card = panel.current?.querySelector<HTMLElement>('[data-today]')
    const row = card?.parentElement
    if (!card || !row || row.scrollWidth <= row.clientWidth) return
    row.scrollLeft = card.offsetLeft - row.offsetLeft - 4
  }, [block])
  const first = block * BLOCK + 1
  const examAfter = new Map(exams.map((e) => [e.slot.dayNumber, e]))
  const rows = [0, 1].map((r) => days.filter((d) => d.dayNumber >= first + r * FIVE && d.dayNumber < first + (r + 1) * FIVE))

  return (
    <div className="space-y-3">
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-9 sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Choose ten days">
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
              className={cn('w-24 shrink-0 rounded-xl px-2.5 py-2 text-left transition sm:w-auto', selected ? 'bg-[#14153b] text-white' : 'bg-white text-[#14153b] ring-1 ring-[#E6E8F0] hover:ring-[#5B6BC0]/50')}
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

      <div ref={panel} role="tabpanel" className="space-y-3">
        {rows.map((row, r) => {
          const ex = row.length ? examAfter.get(row[row.length - 1].dayNumber) : undefined
          return (
            // Phones: one swipeable line per five days (the exam at its end), so the sheet is two short
            // rows instead of a long column. From sm it is a grid again.
            <div
              key={r}
              className="-mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pt-1 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0 sm:pt-0 sm:pb-0 lg:grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,1.15fr)] [&::-webkit-scrollbar]:hidden"
            >
              {row.map((d) => (
                <DayCard key={d.dayNumber} day={d} startsOn={startsOn} links={links} record={records[d.dayNumber]} />
              ))}
              {ex && (
                <div className="w-[9.5rem] shrink-0 snap-start px-[7px] sm:col-span-3 sm:w-auto sm:px-0 lg:col-span-1">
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
