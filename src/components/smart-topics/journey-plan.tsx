'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, ChevronRight, ClipboardCheck, Lock, NotebookPen, Timer } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { JourneyDay, JourneyExam } from '@/modules/mentorship/application/use-cases'
import { percent } from '@/modules/mentorship/application/use-cases'
import { formatStudyTime } from '@/modules/mentorship/domain/gamification'
import { PROGRAMME_DAYS, dateOfDay } from '@/modules/mentorship/domain/schedule'
import { formatDate } from './format'

const BLOCK = 10

const pad = (n: number) => String(n).padStart(2, '0')

interface Links {
  /** The calendar day, to tell "Today" from "Up next" (a catch-up day). */
  currentDay: number
  dayBase: string
  /** Added after the day number, e.g. '/edit' for the director's editor. */
  daySuffix: string
  examBase: string
  director: boolean
}

/** A finished day's record, shown on its card. */
export interface DayRecord {
  score: number | null
  total: number | null
  studySeconds: number | null
  notesSaved: boolean
}

/** A small dot per day, coloured by state — used in the block picker. */
function dotClass(state: JourneyDay['state'], selected: boolean) {
  if (state === 'read') return 'bg-[#f2b705]'
  if (state === 'today') return selected ? 'bg-white' : 'bg-[#14153b]'
  if (state === 'behind') return 'bg-[#2757b8]'
  return selected ? 'bg-white/20' : 'bg-[#14153b]/12'
}

/**
 * One day as a card on the sheet. Today is the ink card; finished days carry a gold check and their
 * score, time and notes; a day still to finish is outlined in blue; days not open yet are faint.
 */
function DayCard({ day, startsOn, links, record }: { day: JourneyDay; startsOn: string; links: Links; record?: DayRecord }) {
  const locked = day.state === 'locked'
  const isToday = day.state === 'today'
  const waitingForSave = locked && day.dayNumber <= links.currentDay

  const badge =
    day.state === 'read' ? (
      <span className="flex size-6 items-center justify-center rounded-full bg-[#f2b705] text-[#14153b]">
        <Check className="size-3.5" aria-label="Done" />
      </span>
    ) : isToday ? (
      <span className="rounded-full bg-[#f2b705] px-2 py-0.5 text-[11px] font-bold text-[#14153b]">{day.dayNumber === links.currentDay ? 'Today' : 'Up next'}</span>
    ) : day.state === 'behind' ? (
      <span className="rounded-full bg-[#2757b8]/10 px-2 py-0.5 text-[11px] font-semibold text-[#2757b8]">To finish</span>
    ) : (
      <Lock className="size-4 text-muted-foreground/60" aria-label="Not open yet" />
    )

  let foot: React.ReactNode = null
  if (links.director && !locked) {
    foot = <span className={day.hasNotes ? 'text-muted-foreground' : 'font-medium text-[#2757b8]'}>{day.hasNotes ? 'Notes ready' : 'No notes yet'}</span>
  } else if (day.state === 'read' && record) {
    foot = (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
        {record.score !== null && record.total !== null && (
          <span className="st-num font-semibold text-foreground">
            {record.score}/{record.total}
          </span>
        )}
        {record.studySeconds !== null && (
          <span className="inline-flex items-center gap-1">
            <Timer className="size-3.5" aria-hidden />
            <span className="st-num">{formatStudyTime(record.studySeconds)}</span>
          </span>
        )}
        {record.notesSaved && <NotebookPen className="size-3.5 text-[#2757b8]" aria-label="Your notes are saved" />}
      </span>
    )
  } else if (isToday) {
    foot = (
      <span className="inline-flex items-center gap-1 font-semibold text-[#f2b705]">
        Open <ArrowRight className="size-3.5" aria-hidden />
      </span>
    )
  } else if (locked) {
    foot = <span className="text-muted-foreground">{waitingForSave ? `After day ${day.dayNumber - 1}` : formatDate(dateOfDay(startsOn, day.dayNumber))}</span>
  }

  const numberCls = cn('st-display st-num leading-none', isToday ? 'text-[#f2b705]' : locked ? 'text-foreground/25' : 'text-foreground')
  const title = (
    <span className={cn('text-sm leading-snug', locked ? 'text-muted-foreground' : 'font-semibold', isToday && 'text-white')}>{locked ? 'Not open yet' : (day.title ?? 'Topic coming soon')}</span>
  )
  const body = (
    <>
      {/* Phones: one slim row — number, title with its record under it, badge. */}
      <span className="flex items-center gap-3 sm:hidden">
        <span className={cn(numberCls, 'w-8 shrink-0 text-2xl')}>{pad(day.dayNumber)}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate">{title}</span>
          {foot && <span className="mt-0.5 block truncate text-xs">{foot}</span>}
        </span>
        <span className="shrink-0">{badge}</span>
      </span>
      {/* Wider: the card. */}
      <span className="hidden flex-1 flex-col sm:flex">
        <span className="flex items-start justify-between gap-2">
          <span className={cn(numberCls, 'text-3xl')}>{pad(day.dayNumber)}</span>
          {badge}
        </span>
        <span className="mt-3 line-clamp-2">{title}</span>
        {foot && <span className="mt-auto block pt-3 text-xs">{foot}</span>}
      </span>
    </>
  )

  const cls = cn(
    'block rounded-xl border px-3 py-2.5 transition-colors sm:flex sm:min-h-36 sm:flex-col sm:rounded-2xl sm:p-4',
    day.state === 'read' && 'border-border bg-white hover:border-[#14153b]/30',
    isToday && 'border-[#14153b] bg-[#14153b] shadow-lg shadow-[#14153b]/15',
    day.state === 'behind' && 'border-[#2757b8]/45 bg-white hover:border-[#2757b8]',
    locked && 'border-dashed border-[#14153b]/15 bg-transparent',
  )
  if (locked) return <div className={cls}>{body}</div>
  return (
    <Link href={`${links.dayBase}/${day.dayNumber}${links.daySuffix}`} className={cls}>
      {body}
    </Link>
  )
}

/** The exam that closes each five days, as a slim full-width row between the cards. */
function ExamRow({ exam, startsOn, links }: { exam: JourneyExam; startsOn: string; links: Links }) {
  const name = exam.slot.kind === 'final' ? 'Final exam' : exam.slot.kind === 'mega' ? 'Mega exam' : 'Exam'
  let right: React.ReactNode
  let href: string | null = null
  if (links.director) {
    right = `${exam.questionCount} questions · edit`
    href = `${links.examBase}/${exam.examId}`
  } else if (exam.state === 'open') {
    right = `Open · ${exam.daysLeft} ${exam.daysLeft === 1 ? 'day' : 'days'} left`
    href = `${links.examBase}/${exam.examId}`
  } else if (exam.state === 'taken' && exam.attempt) {
    right = `${percent(exam.attempt.score, exam.attempt.total)}% · see mistakes`
    href = `${links.examBase}/${exam.examId}`
  } else if (exam.state === 'missed') {
    right = 'Missed'
  } else {
    right = `Opens ${formatDate(dateOfDay(startsOn, exam.slot.dayNumber))}`
  }
  const open = exam.state === 'open' && !links.director
  const body = (
    <>
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', open ? 'bg-[#f2b705] text-[#14153b]' : 'bg-[#14153b]/6 text-[#14153b]/70')}>
        <ClipboardCheck className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 text-sm font-semibold">
        {name} <span className="font-normal text-muted-foreground">· after day {exam.slot.dayNumber}</span>
      </span>
      <span className={cn('shrink-0 text-xs', href ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{right}</span>
      {href && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
    </>
  )
  const cls = cn('col-span-full flex items-center gap-3 rounded-xl border px-3 py-2', open ? 'border-[#f2b705]/60 bg-[#f2b705]/10' : 'border-border bg-white/60')
  return href ? (
    <Link href={href} className={cn(cls, 'transition-colors hover:border-[#14153b]/30')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/**
 * The 90 days as a sheet, ten at a time. The picker shows every block with a dot per day, so the whole
 * programme reads at a glance; the sheet below lays the chosen ten out as cards, with the exam that
 * closes each five days as a row between them. It opens on the block you're in.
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
  /** Per-day records for finished days (student view), keyed by day number. */
  records?: Record<number, DayRecord>
}) {
  const links: Links = { currentDay, dayBase, daySuffix, examBase, director }
  const blocks = Math.ceil(PROGRAMME_DAYS / BLOCK)
  const [block, setBlock] = useState(() => Math.min(blocks - 1, Math.max(0, Math.floor((currentDay - 1) / BLOCK))))
  const first = block * BLOCK + 1
  const visible = days.filter((d) => d.dayNumber >= first && d.dayNumber < first + BLOCK)
  const examAfter = new Map(exams.map((e) => [e.slot.dayNumber, e]))

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Phones: one row that scrolls sideways. Wider: a grid. */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-9" role="tablist" aria-label="Choose ten days">
        {Array.from({ length: blocks }, (_, b) => {
          const from = b * BLOCK + 1
          const to = Math.min(PROGRAMME_DAYS, from + BLOCK - 1)
          const inBlock = days.filter((d) => d.dayNumber >= from && d.dayNumber <= to)
          const done = inBlock.filter((d) => d.state === 'read').length
          const here = inBlock.some((d) => d.state === 'today')
          const selected = b === block
          return (
            <button
              key={b}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setBlock(b)}
              className={cn(
                'w-24 shrink-0 rounded-xl border px-2.5 py-2 text-left transition-colors sm:w-auto',
                selected ? 'border-[#14153b] bg-[#14153b] text-white' : 'border-border bg-white hover:border-[#14153b]/30',
              )}
            >
              <span className="flex items-baseline justify-between gap-1">
                <span className="st-num text-xs font-semibold">
                  {from}–{to}
                </span>
                {here ? (
                  <span className={cn('size-1.5 rounded-full', selected ? 'bg-[#f2b705]' : 'bg-[#14153b]')} aria-label="You are here" />
                ) : (
                  done > 0 && <span className={cn('st-num text-[10px]', selected ? 'text-white/60' : 'text-muted-foreground')}>{done}/{inBlock.length}</span>
                )}
              </span>
              <span className="mt-2 flex gap-[3px]" aria-hidden>
                {inBlock.map((d) => (
                  <span key={d.dayNumber} className={cn('h-1.5 flex-1 rounded-full', dotClass(d.state, selected))} />
                ))}
              </span>
            </button>
          )
        })}
      </div>

      <div role="tabpanel" className="grid gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-5">
        {visible.flatMap((d) => {
          const ex = examAfter.get(d.dayNumber)
          const card = <DayCard key={`d${d.dayNumber}`} day={d} startsOn={startsOn} links={links} record={records[d.dayNumber]} />
          return ex ? [card, <ExamRow key={`e${d.dayNumber}`} exam={ex} startsOn={startsOn} links={links} />] : [card]
        })}
      </div>
    </div>
  )
}
