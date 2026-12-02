import { Fragment } from 'react'
import Link from 'next/link'
import { ArrowRight, BarChart3, Bell, Check, Sparkles, Timer, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Journey, JourneyDay, JourneyExam, RevisionQuestion, StudentAnalysis } from '@/modules/mentorship/application/use-cases'
import { JourneyPlan, type DayRecord } from './journey-plan'
import { RevisionCard } from './revision-card'
import { percent } from '@/modules/mentorship/application/use-cases'
import { formatStudyTime } from '@/modules/mentorship/domain/gamification'
import { PROGRAMME_DAYS, dateOfDay } from '@/modules/mentorship/domain/schedule'
import { classSummary } from '@/modules/mentorship/domain/class-summary'
import { formatDate } from './format'
import { MyAnalysis } from './my-analysis'
import { StudentAnalysisPicker } from './student-analysis-picker'
import { ProgrammeCalendar, type CalendarMark } from './programme-calendar'
import { Fold } from './fold'
import { analyse } from '@/modules/mentorship/domain/analysis'

const WEEKLY_GOAL = 5
/** Gold, silver, bronze — a thin ring round the top three initials, nothing louder. */
const PLACE_RING = ['ring-[#f2b705]', 'ring-[#aeb3c2]', 'ring-[#c98b5a]'] as const

const initialOf = (name: string) => (name.trim()[0] ?? '?').toUpperCase()
const box = 'rounded-2xl bg-white ring-1 ring-[#E6E8F0]'

/**
 * The whole programme as a strip: one slim capsule per day and a taller one for each exam (after every
 * fifth day). A capsule whose date has come opens that day or exam; one still in the future does
 * nothing. Done days are periwinkle, today gold and tall, missed rose, future faint.
 */
function JourneyStrip({ days, exams, dayBase, examBase, director }: { days: JourneyDay[]; exams: JourneyExam[]; dayBase: string; examBase: string; director: boolean }) {
  const examAfter = new Map(exams.map((e) => [e.slot.dayNumber, e]))
  const hit = 'group flex h-8 items-end rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[#5B6BC0]'
  return (
    <div className="flex items-end gap-px sm:gap-[2px]">
      {days.map((d) => {
        const open = director || d.state !== 'locked'
        const bar = (
          <span
            className={cn(
              'block w-full rounded-full transition-[height]',
              d.state === 'today' ? 'h-6' : 'h-3.5',
              d.state === 'read' && 'bg-[#5B6BC0]',
              d.state === 'today' && 'bg-[#f2b705]',
              d.state === 'behind' && (director ? 'bg-[#C9CDDC]' : 'bg-[#E88A9A]'),
              d.state === 'locked' && 'bg-[#E3E6EF]',
              open && 'group-hover:h-6',
            )}
          />
        )
        const label = `Day ${d.dayNumber}${d.title && d.state !== 'locked' ? ` · ${d.title}` : ''}${d.state === 'read' ? ' · done' : d.state === 'behind' && !director ? ' · missed' : d.state === 'locked' ? ' · not open yet' : ''}`
        const ex = examAfter.get(d.dayNumber)
        const examOpen = ex && (director || ex.state !== 'locked')
        const examLabel = ex ? `${ex.slot.kind === 'final' ? 'Final exam' : ex.slot.kind === 'mega' ? 'Mega exam' : 'Exam'} after day ${ex.slot.dayNumber}${ex.attempt ? ` · ${percent(ex.attempt.score, ex.attempt.total)}%` : ex.state === 'open' ? ' · open now' : ex.state === 'missed' ? ' · missed' : ''}` : ''
        const examBar = ex && (
          <span
            className={cn(
              'block w-full rounded-full',
              ex.slot.kind === 'window' ? 'h-6' : 'h-8',
              ex.state === 'taken' && (ex.slot.kind === 'mega' ? 'bg-[#f2b705]' : 'bg-[#14153b]'),
              ex.state === 'open' && 'bg-white ring-2 ring-[#f2b705]',
              ex.state === 'missed' && 'bg-[#E88A9A]',
              ex.state === 'locked' && 'ring-[1.5px] ring-[#C9CDDC] ring-inset',
            )}
          />
        )
        return (
          <Fragment key={d.dayNumber}>
            {open ? (
              <Link href={`${dayBase}/${d.dayNumber}`} title={label} aria-label={label} className={cn(hit, 'flex-1')}>
                {bar}
              </Link>
            ) : (
              <span title={label} className="flex h-8 flex-1 items-end">
                {bar}
              </span>
            )}
            {ex &&
              (examOpen ? (
                <Link href={`${examBase}/${ex.examId}`} title={examLabel} aria-label={examLabel} className={cn(hit, 'flex-[1.6]')}>
                  {examBar}
                </Link>
              ) : (
                <span title={examLabel} className="flex h-8 flex-[1.6] items-end">
                  {examBar}
                </span>
              ))}
          </Fragment>
        )
      })}
    </div>
  )
}

function HeroStat({ label, value, sub, href }: { label: string; value: React.ReactNode; sub: string; href?: string }) {
  const body = (
    <>
      <span className="block text-[11.5px] font-bold tracking-[0.08em] text-[#8a8a9c] uppercase">{label}</span>
      <span className="st-num mt-0.5 block text-2xl leading-tight font-extrabold">{value}</span>
      <span className="block text-[12.5px] text-[#5f6178]">{sub}</span>
    </>
  )
  const cls = 'block px-3 first:pl-0 sm:px-4'
  return href ? (
    <Link href={href} className={cn(cls, 'hover:text-[#5B6BC0]')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

function Card({ id, title, aside, children, footer }: { id?: string; title: string; aside?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section id={id} className={cn(box, 'scroll-mt-20 p-5')}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-base font-extrabold">{title}</h2>
        {aside && <span className="st-num text-xs font-semibold text-[#5f6178]">{aside}</span>}
      </div>
      {children}
      {footer && <p className="mt-2 text-xs text-[#5f6178]">{footer}</p>}
    </section>
  )
}

/** One ranked person: place, initial, name with a bar against the leader, and the value. */
function Ranked({ place, name, value, share, you, row }: { place: number; name: string; value: React.ReactNode; share: number; you?: boolean; row: number }) {
  return (
    // Phones show the first three rows and you; the rest from sm.
    <li className={cn('flex items-center gap-3 rounded-lg px-2 py-2', you && 'bg-[#FFF6DC]', row >= 3 && !you && 'hidden sm:flex')}>
      <span className="st-num w-4 shrink-0 text-center text-xs font-bold text-[#8a8a9c]">{place}</span>
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold',
          you ? 'bg-[#14153b] text-[#f2b705]' : 'bg-[#EEF0F8] text-[#14153b]',
          place <= 3 && cn('ring-2 ring-offset-1 ring-offset-white', PLACE_RING[place - 1]),
        )}
      >
        {you ? 'Y' : initialOf(name)}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-sm', you ? 'font-extrabold' : 'font-semibold')}>{you ? 'You' : name}</span>
        <span className="mt-1 block h-1 overflow-hidden rounded-full bg-[#EEF0F5]">
          <span className={cn('block h-full rounded-full', you ? 'bg-[#f2b705]' : 'bg-[#5B6BC0]')} style={{ width: `${Math.max(4, Math.round(share * 100))}%` }} />
        </span>
      </span>
      <span className="st-num shrink-0 text-sm font-bold">{value}</span>
    </li>
  )
}

function Goal({ href, title, detail, value, max, done }: { href: string; title: string; detail: string; value: number; max: number; done?: boolean }) {
  const pct = Math.min(100, Math.round((value / Math.max(1, max)) * 100))
  return (
    <Link href={href} className={cn(box, 'block p-4 transition hover:ring-[#5B6BC0]/50')}>
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm font-bold">{title}</span>
        {done ? (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#f2b705] text-[#14153b]">
            <Check className="size-3.5" aria-label="Done" />
          </span>
        ) : (
          <span className="st-num shrink-0 text-xs font-semibold text-[#5f6178]">{detail}</span>
        )}
      </span>
      <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-[#EEF0F5]">
        <span className={cn('block h-full rounded-full', done ? 'bg-[#f2b705]' : 'bg-[#5B6BC0]')} style={{ width: `${pct}%` }} />
      </span>
    </Link>
  )
}

interface Reminder {
  href: string
  title: string
  sub: string
  tone: 'blue' | 'rose' | 'gold'
}
const REMINDER_TONE = { blue: 'bg-[#DDE2F6] text-[#3c4a9e]', rose: 'bg-[#FDECEE] text-[#b3263a]', gold: 'bg-[#FFF2D4] text-[#7a5a00]' } as const

function Reminders({ items, className }: { items: Reminder[]; className?: string }) {
  if (items.length === 0) return null
  return (
    <div className={className}>
      <p className="mb-1.5 text-base font-extrabold">Reminders</p>
      <ul>
        {items.slice(0, 4).map((r) => (
          <li key={r.title}>
            <Link href={r.href} className="flex items-center gap-3 rounded-xl px-1 py-2 transition hover:bg-[#F7F8FC]">
              <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', REMINDER_TONE[r.tone])}>
                <Bell className="size-4" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">{r.title}</span>
                <span className="block truncate text-[12.5px] text-[#8a8a9c]">{r.sub}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Smart Topics home, laid out as a board: the main column has today's topic (with the whole 90 days
 * as a strip), the ten-day sheet with its exams, the speed run and leaderboard, and this week's goals;
 * the side column has the student's done / missed counts, the programme calendar, reminders and a
 * short analysis. A director sees the same board with the class's figures in the side column.
 * Built to read in about two screens: the full analysis stays folded until asked for.
 */
export function HomeBoard({
  journey,
  revision = [],
  studentAnalyses,
  name,
}: {
  journey: Journey
  revision?: RevisionQuestion[]
  /** Director only: every student's analysis, picked one at a time. */
  studentAnalyses?: StudentAnalysis[]
  /** The viewer's name, for the side column. */
  name?: string
}) {
  const { links, currentDay, today, streak, ranking, exams, next, readCount, weekDone, revisionCount, speedRun, dayLog, director } = journey
  const startsOn = journey.enrolment.startsOn
  const records: Record<number, DayRecord> = Object.fromEntries(dayLog.map((d) => [d.dayNumber, { score: d.score, total: d.total, studySeconds: d.studySeconds, notesSaved: d.notesSaved }]))
  const started = currentDay >= 1
  const openExam = exams.find((e) => e.state === 'open')
  const lastTaken = [...exams].reverse().find((e) => e.attempt)
  const lastPct = lastTaken?.attempt ? percent(lastTaken.attempt.score, lastTaken.attempt.total) : null
  const mine = ranking.mine
  const readiness = next ? journey.days.filter((d) => d.dayNumber >= next.slot.coversFrom && d.dayNumber <= next.slot.coversTo) : []
  const readyDone = readiness.filter((d) => d.state === 'read').length
  const focusDay = today ?? (started ? journey.days[Math.min(currentDay, PROGRAMME_DAYS) - 1] : null)
  const leaders = [...ranking.top, ...(ranking.me ? [ranking.me] : [])].slice(0, 6)
  const topPoints = Math.max(1, ...leaders.map((r) => r.points))
  const missedDays = director ? [] : journey.days.filter((d) => d.state === 'behind')
  const toGo = Math.max(0, PROGRAMME_DAYS - readCount - missedDays.length)
  const analysis = director
    ? null
    : analyse({
        currentDay,
        days: journey.days.map((d) => {
          const log = dayLog.find((l) => l.dayNumber === d.dayNumber)
          return { dayNumber: d.dayNumber, done: d.state === 'read', score: log?.score ?? null, total: log?.total ?? null, studySeconds: log?.studySeconds ?? null, notesSaved: log?.notesSaved ?? false }
        }),
        exams: exams.map((e) => ({ dayNumber: e.slot.dayNumber, kind: e.slot.kind, state: e.state, attempt: e.attempt })),
      })
  const cls = director && studentAnalyses ? classSummary(studentAnalyses) : null
  const slowest = Math.max(1, ...(speedRun?.top.map((r) => r.seconds) ?? [1]))
  const ranked = mine && mine.points > 0
  const todayDate = dateOfDay(startsOn, Math.max(1, currentDay))
  const dateFmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' }).format(new Date(`${todayDate}T00:00:00Z`))
  const dateBits = { month: dateFmt({ month: 'short' }), day: dateFmt({ day: 'numeric' }), weekday: dateFmt({ weekday: 'long' }) }

  // The calendar: every programme day on its date.
  const examDays = new Set(exams.map((e) => e.slot.dayNumber))
  const marks: CalendarMark[] = journey.days.map((d) => ({
    date: dateOfDay(startsOn, d.dayNumber),
    dayNumber: d.dayNumber,
    exam: examDays.has(d.dayNumber),
    tone: director
      ? d.dayNumber === currentDay
        ? 'today'
        : d.hasNotes
          ? 'ready'
          : 'empty'
      : d.state === 'read'
        ? 'done'
        : d.state === 'behind'
          ? 'missed'
          : d.state === 'today'
            ? 'today'
            : 'ahead',
  }))
  const legend: { tone: CalendarMark['tone']; label: string }[] = director
    ? [
        { tone: 'ready', label: 'Notes ready' },
        { tone: 'empty', label: 'No notes' },
        { tone: 'today', label: 'Today' },
      ]
    : [
        { tone: 'done', label: 'Done' },
        { tone: 'missed', label: 'Missed' },
        { tone: 'today', label: 'Today' },
      ]

  // Reminders: what needs doing, most urgent first.
  const reminders: Reminder[] = []
  if (director) {
    const upcoming = journey.days.filter((d) => d.dayNumber > currentDay && d.dayNumber <= currentDay + 7 && !d.hasNotes).length
    if (upcoming) reminders.push({ href: '#plan', title: `${upcoming} of the next 7 days have no notes`, sub: 'Upload them before they open', tone: 'rose' })
    if (cls && cls.needsAttention) reminders.push({ href: '#analysis-more', title: `${cls.needsAttention} ${cls.needsAttention === 1 ? 'student needs' : 'students need'} attention`, sub: 'Missed 3+ of the last 7 days', tone: 'gold' })
    if (next) reminders.push({ href: `${links.examBase}/${next.examId}`, title: `${next.slot.kind === 'mega' ? 'Mega exam' : next.slot.kind === 'final' ? 'Final exam' : 'Exam'} after day ${next.slot.dayNumber}`, sub: `${next.questionCount} questions ready`, tone: 'blue' })
  } else {
    if (openExam) reminders.push({ href: `${links.examBase}/${openExam.examId}`, title: `${openExam.slot.kind === 'mega' ? 'Mega exam' : openExam.slot.kind === 'final' ? 'Final exam' : 'Exam'} is open`, sub: `${openExam.daysLeft} ${openExam.daysLeft === 1 ? 'day' : 'days'} left to take it`, tone: 'gold' })
    else if (next) reminders.push({ href: '#plan', title: `${next.slot.kind === 'mega' ? 'Mega exam' : next.slot.kind === 'final' ? 'Final exam' : 'Exam'} after day ${next.slot.dayNumber}`, sub: `Opens ${formatDate(next.opensOn)} · ${readyDone} of ${readiness.length} days read`, tone: 'blue' })
    if (revisionCount > 0) reminders.push({ href: '#revise', title: `Revise ${revisionCount} missed ${revisionCount === 1 ? 'question' : 'questions'}`, sub: 'A minute now makes them stick', tone: 'rose' })
    if (missedDays[0]) reminders.push({ href: `${links.dayBase}/${missedDays[0].dayNumber}`, title: `${missedDays.length} missed ${missedDays.length === 1 ? 'day' : 'days'} · catch up day ${missedDays[0].dayNumber}`, sub: missedDays[0].title ?? 'Finish it any time', tone: 'rose' })
    if (started && !journey.doneToday && streak > 0) reminders.push({ href: focusDay ? `${links.dayBase}/${focusDay.dayNumber}` : '#plan', title: `Keep your ${streak}-day streak`, sub: 'Finish today’s topic', tone: 'gold' })
  }

  const heroButton = 'inline-flex h-11 items-center gap-2 rounded-xl bg-[#EEF0F8] px-4 text-sm font-bold text-[#14153b] transition hover:bg-[#DDE2F6]'

  return (
    <div className="space-y-5">
      {/* Heading: the module's mark and name on the left, today's date and programme day on the right. */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#14153b] text-[#f2b705] shadow-[0_8px_18px_-10px_rgba(20,21,59,.7)] sm:size-14">
            <Sparkles className="size-6 sm:size-7" strokeWidth={2.2} aria-hidden />
          </span>
          <div>
            <p className="text-[11px] font-bold tracking-[0.16em] text-[#5B6BC0] uppercase">90-day programme</p>
            <h1 className="mt-0.5 text-[28px] leading-none font-black tracking-[-0.03em] sm:text-[34px]">Smart Topics</h1>
          </div>
        </div>
        {started && (
          <div className="flex items-center gap-3 rounded-2xl bg-white py-2 pr-4 pl-2 ring-1 ring-[#E6E8F0]">
            <span className="flex w-12 flex-col items-center overflow-hidden rounded-xl ring-1 ring-[#E6E8F0]">
              <span className="w-full bg-[#5B6BC0] py-0.5 text-center text-[10px] font-extrabold tracking-[0.12em] text-white uppercase">{dateBits.month}</span>
              <span className="st-num py-1 text-xl leading-none font-black">{dateBits.day}</span>
            </span>
            <span>
              <span className="block text-sm font-extrabold">{dateBits.weekday}</span>
              <span className="mt-1 flex items-center gap-2">
                <span className="st-num text-xs font-bold text-[#5f6178]">
                  Day {Math.min(currentDay, PROGRAMME_DAYS)} of {PROGRAMME_DAYS}
                </span>
                <span className="h-1.5 w-16 overflow-hidden rounded-full bg-[#EEF0F5]" aria-hidden>
                  <span className="block h-full rounded-full bg-[#5B6BC0]" style={{ width: `${Math.round((Math.min(currentDay, PROGRAMME_DAYS) / PROGRAMME_DAYS) * 100)}%` }} />
                </span>
              </span>
            </span>
          </div>
        )}
      </header>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        {/* ── Main column ── */}
        <div className="min-w-0 space-y-5 lg:flex-1">
          {/* Today */}
          <section className={cn(box, 'p-5 shadow-[0_10px_30px_-22px_rgba(20,21,59,.5)] sm:p-6')}>
            <div className="flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-extrabold tracking-[0.12em] text-[#b07400] uppercase">
                  {director ? 'Latest day' : focusDay && focusDay.dayNumber < currentDay ? 'Up next · catch up' : 'Today'}
                  {started && focusDay ? ` · Day ${focusDay.dayNumber}` : ''}
                </p>
                <h2 className="mt-1.5 text-[22px] leading-snug font-extrabold sm:text-[26px]">{started && focusDay ? (focusDay.title ?? 'Topic coming soon') : `Opens ${formatDate(startsOn)}`}</h2>
                <div className="mt-4 flex flex-wrap gap-2.5">
                  {started && focusDay && (
                    <Link href={`${links.dayBase}/${focusDay.dayNumber}`} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#5B6BC0] px-5 text-[15px] font-bold text-white transition hover:bg-[#4a59ad]">
                      {director ? 'Open the day' : focusDay.state === 'read' ? 'Open again' : 'Start today'} <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  )}
                  <a href="#rank" className={heroButton}>
                    <Trophy className="size-4 text-[#b07400]" aria-hidden />
                    {ranked ? (
                      <>
                        My rank <span className="st-num rounded-md bg-[#f2b705] px-1.5 py-0.5 text-xs font-extrabold">#{mine.rank}</span>
                      </>
                    ) : (
                      'Leaderboard'
                    )}
                  </a>
                  <a href="#analysis-more" className={heroButton}>
                    <BarChart3 className="size-4 text-[#5B6BC0]" aria-hidden /> {director ? 'Analysis' : 'My analysis'}
                  </a>
                </div>
              </div>
              {/* stacked books */}
              <div aria-hidden className="relative hidden h-28 w-36 shrink-0 sm:block">
                <span className="absolute bottom-1 left-2 h-5 w-28 -skew-x-12 rounded-md bg-[#5B6BC0]" />
                <span className="absolute bottom-7 left-4 h-5 w-24 -skew-x-12 rounded-md bg-[#E88A9A]" />
                <span className="absolute bottom-[3.25rem] left-1 h-5 w-[6.5rem] -skew-x-12 rounded-md bg-[#f2b705]" />
                <span className="absolute bottom-[4.75rem] left-6 h-4 w-20 -skew-x-12 rounded-md bg-[#14153b]" />
              </div>
            </div>

            <div className="mt-4">
              <JourneyStrip days={journey.days} exams={exams} dayBase={links.dayBase} examBase={links.examBase} director={director} />
              <div className="mt-1 flex justify-between text-[11.5px] font-semibold text-[#8a8a9c]">
                <span>Day 1</span>
                <span>Day {PROGRAMME_DAYS}</span>
              </div>
            </div>

            {!director && (
              <div className="mt-4 grid grid-cols-3 divide-x divide-[#EEF0F5] border-t border-[#EEF0F5] pt-4">
                <HeroStat label="In a row" value={streak} sub={streak === 1 ? 'day' : 'days'} />
                <HeroStat href="#rank" label="This week" value={ranked ? `#${mine.rank}` : '–'} sub={ranked ? `${mine.points} points` : 'finish a day'} />
                <HeroStat
                  href={lastTaken ? `${links.examBase}/${lastTaken.examId}` : undefined}
                  label="Last exam"
                  value={lastPct !== null ? `${lastPct}%` : '–'}
                  sub={lastPct !== null ? `after day ${lastTaken!.slot.dayNumber}` : next ? `in ${next.state === 'open' ? next.daysLeft : next.daysUntil}d` : 'none yet'}
                />
              </div>
            )}
          </section>

          {/* Phones: what needs doing, straight after today (the side column comes last). */}
          <Reminders items={reminders} className={cn(box, 'px-4 py-3 lg:hidden')} />

          {/* The 90 days, ten at a time */}
          <section id="plan" className="scroll-mt-20">
            <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
              <h2 className="text-lg font-extrabold">{director ? 'The 90 days' : 'My 90 days'}</h2>
              {!director && (
                <p className="st-num text-xs font-semibold text-[#5f6178]">
                  {readCount} finished · {dayLog.filter((d) => d.notesSaved).length} with my notes
                </p>
              )}
            </div>
            <JourneyPlan days={journey.days} exams={exams} currentDay={currentDay} startsOn={startsOn} dayBase={links.dayBase} examBase={links.examBase} director={director} records={records} />
          </section>

          {/* Speed run + leaderboard */}
          <div className="grid gap-4 md:grid-cols-2">
            {speedRun && (
              <Card
                title="Speed run"
                aside={`Day ${speedRun.dayNumber}`}
                footer={speedRun.mineSeconds !== null ? `Your time: ${formatStudyTime(speedRun.mineSeconds)}` : speedRun.top[0] ? `Fastest so far: ${formatStudyTime(speedRun.top[0].seconds)}` : 'Quicker passes rank higher'}
              >
                {speedRun.top.length === 0 ? (
                  <p className="py-4 text-center text-sm text-[#5f6178]">Nobody has finished this topic yet.</p>
                ) : (
                  <ol>
                    {speedRun.top.slice(0, 5).map((r, i) => (
                      <Ranked key={i} row={i} place={i + 1} name={r.name} value={formatStudyTime(r.seconds)} share={r.seconds / slowest} you={r.mine} />
                    ))}
                  </ol>
                )}
              </Card>
            )}
            <Card
              id="rank"
              title="Leaderboard"
              aside={`This week · ${ranking.total} ${ranking.total === 1 ? 'student' : 'students'}`}
              footer={
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span>{ranked ? (ranking.rival ? `${ranking.rival.gap} points behind ${ranking.rival.name}` : 'You are first this week') : 'Smart Topics points this week'}</span>
                  <Link href="/progress/leaderboard" className="font-bold text-[#0a6f84] hover:underline">
                    Full leaderboard ›
                  </Link>
                </span>
              }
            >
              {leaders.length === 0 ? (
                <p className="py-4 text-center text-sm text-[#5f6178]">Finish a day to appear here.</p>
              ) : (
                <ol>
                  {leaders.map((r, i) => (
                    <Ranked key={r.id} row={i} place={r.rank} name={r.name} value={r.points} share={r.points / topPoints} you={r.id === mine?.id} />
                  ))}
                </ol>
              )}
            </Card>
          </div>

          {/* This week */}
          {!director && (
            <section>
              <h2 className="mb-2.5 text-lg font-extrabold">This week</h2>
              <div className="grid gap-2 sm:grid-cols-3">
                <Goal href="#plan" title={`Finish ${WEEKLY_GOAL} days`} detail={`${Math.min(weekDone, WEEKLY_GOAL)} / ${WEEKLY_GOAL}`} value={weekDone} max={WEEKLY_GOAL} done={weekDone >= WEEKLY_GOAL} />
                {revisionCount > 0 && <Goal href="#revise" title="Go over missed questions" detail={`${revisionCount} left`} value={0} max={revisionCount} />}
                {next && readiness.length > 0 && <Goal href="#plan" title={`Ready for the day ${next.slot.dayNumber} exam`} detail={`${readyDone} / ${readiness.length} days`} value={readyDone} max={readiness.length} done={readyDone === readiness.length} />}
              </div>
            </section>
          )}

          {revision.length > 0 && (
            <div id="revise" className="scroll-mt-20">
              <RevisionCard questions={revision} />
            </div>
          )}

          {/* The full analysis, folded to keep the board short */}
          {(analysis || studentAnalyses) && (
            <Fold id="analysis-more" title={director ? 'Student analysis' : 'My full analysis'} sub={director ? 'One student at a time' : undefined}>
              {analysis ? <MyAnalysis analysis={analysis} /> : <StudentAnalysisPicker students={studentAnalyses ?? []} />}
            </Fold>
          )}
        </div>

        {/* ── Side column ── */}
        <aside className="min-w-0 space-y-5 rounded-3xl bg-white p-4 ring-1 ring-[#E6E8F0] sm:p-5 lg:w-[340px] lg:shrink-0">
          {director ? (
            <div>
              <p className="text-base font-extrabold">Class today</p>
              <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
                <Count value={cls ? `${cls.doneToday}/${cls.started}` : '–'} label="Logged" tone="blue" />
                <Count value={cls ? cls.regular : '–'} label="Regular" tone="plain" />
                <Count value={cls ? cls.needsAttention : '–'} label="Attention" tone="rose" />
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-3">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-[#DDE2F6] text-xl font-extrabold text-[#3c4a9e] ring-2 ring-[#5B6BC0] ring-offset-2">{initialOf(name ?? 'You')}</span>
                <span className="min-w-0">
                  <span className="block truncate text-base font-extrabold">{name ?? 'You'}</span>
                  <span className="block text-xs text-[#5f6178]">
                    {streak} {streak === 1 ? 'day' : 'days'} in a row{ranked ? ` · #${mine.rank} this week` : ''}
                  </span>
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
                <Count value={readCount} label="Done" tone="blue" />
                <Count value={missedDays.length} label="Missed" tone="rose" />
                <Count value={toGo} label="To go" tone="plain" />
              </div>
            </div>
          )}

          {/* On phones the strip and the 90-day sheet already show every day; the calendar would only add length. */}
          <div className="hidden lg:block">
            <ProgrammeCalendar marks={marks} today={todayDate} legend={legend} />
          </div>

          <Reminders items={reminders} className="hidden lg:block" />

          {(analysis || cls) && (
            <div className="rounded-2xl bg-[#F7F8FC] p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-base font-extrabold">{director ? 'Class averages' : 'My analysis'}</p>
                <a href="#analysis-more" className="text-xs font-bold text-[#5B6BC0] hover:underline">
                  Full ›
                </a>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {analysis ? (
                  <>
                    <Mini label="Attendance" value={analysis.attendancePct !== null ? `${Math.round(analysis.attendancePct)}%` : '–'} />
                    <Mini label="Quick checks" value={analysis.quickCheckPct !== null ? `${Math.round(analysis.quickCheckPct)}%` : '–'} />
                    <Mini label="Avg. time" value={analysis.avgStudySeconds !== null ? formatStudyTime(analysis.avgStudySeconds) : '–'} icon />
                    <Mini label="Exams" value={analysis.examPct !== null ? `${Math.round(analysis.examPct)}%` : '–'} />
                  </>
                ) : (
                  cls && (
                    <>
                      <Mini label="Attendance" value={cls.avgAttendance !== null ? `${cls.avgAttendance}%` : '–'} />
                      <Mini label="Performance" value={cls.avgScore !== null ? `${cls.avgScore}` : '–'} />
                    </>
                  )
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}

function Count({ value, label, tone }: { value: React.ReactNode; label: string; tone: 'blue' | 'rose' | 'plain' }) {
  const c = { blue: 'bg-[#EEF0F8] text-[#14153b]', rose: 'bg-[#FDECEE] text-[#b3263a]', plain: 'bg-[#F4F4F7] text-[#14153b]' }[tone]
  return (
    <span className={cn('rounded-xl px-1 py-2.5', c)}>
      <b className="st-num block text-xl leading-tight">{value}</b>
      <span className="text-[11.5px] font-bold opacity-80">{label}</span>
    </span>
  )
}

function Mini({ label, value, icon = false }: { label: string; value: string; icon?: boolean }) {
  return (
    <span className="rounded-xl bg-white px-3 py-2">
      <span className="block text-[11.5px] font-bold text-[#8a8a9c]">{label}</span>
      <b className="st-num inline-flex items-center gap-1 text-[17px]">
        {icon && <Timer className="size-3.5 text-[#8a8a9c]" aria-hidden />}
        {value}
      </b>
    </span>
  )
}
