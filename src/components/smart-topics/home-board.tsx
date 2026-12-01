import { Fragment } from 'react'
import Link from 'next/link'
import { ArrowRight, BarChart3, Check, ClipboardCheck, RotateCcw, Timer, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Journey, JourneyDay, JourneyExam, RevisionQuestion, StudentAnalysis } from '@/modules/mentorship/application/use-cases'
import { JourneyPlan, type DayRecord } from './journey-plan'
import { RevisionCard } from './revision-card'
import { percent } from '@/modules/mentorship/application/use-cases'
import { formatStudyTime } from '@/modules/mentorship/domain/gamification'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'
import { formatDate } from './format'
import { MyAnalysis } from './my-analysis'
import { StudentAnalysisPicker } from './student-analysis-picker'
import { analyse } from '@/modules/mentorship/domain/analysis'

const WEEKLY_GOAL = 5
/** Gold, silver, bronze — a thin ring round the top three initials, nothing louder. */
const PLACE_RING = ['ring-[#f2b705]', 'ring-[#aeb3c2]', 'ring-[#c98b5a]'] as const

const pad = (n: number) => String(n).padStart(2, '0')
const initialOf = (name: string) => (name.trim()[0] ?? '?').toUpperCase()

/**
 * The whole programme as a strip: one slim capsule per day and a taller one for each exam (after every
 * fifth day). A capsule whose date has come — today or earlier — opens that day or exam; one still in
 * the future does nothing. Done days are gold, today white, days to finish blue, future faint.
 */
function JourneyStrip({
  days,
  exams,
  done,
  dayBase,
  examBase,
  director,
}: {
  days: JourneyDay[]
  exams: JourneyExam[]
  done: number
  dayBase: string
  examBase: string
  director: boolean
}) {
  const examAfter = new Map(exams.map((e) => [e.slot.dayNumber, e]))
  const hit = 'group flex h-9 items-end outline-none focus-visible:ring-2 focus-visible:ring-[#f2b705] rounded-sm'
  return (
    <div>
      <div className="flex items-end gap-px sm:gap-[3px]">
        {days.map((d) => {
          const open = director || d.state !== 'locked'
          const dayBar = (
            <span
              className={cn(
                'block w-full rounded-full transition-[height,background-color]',
                d.state === 'today' ? 'h-5' : 'h-3.5',
                d.state === 'read' && 'bg-[#f2b705]',
                d.state === 'today' && 'bg-white',
                d.state === 'behind' && 'bg-[#8fb0ee]',
                d.state === 'locked' && 'bg-white/15',
                open && 'group-hover:h-6 group-hover:bg-white',
              )}
            />
          )
          const label = `Day ${d.dayNumber}${d.title && d.state !== 'locked' ? ` · ${d.title}` : ''}${d.state === 'read' ? ' · done' : d.state === 'locked' ? ' · not open yet' : ''}`
          const ex = examAfter.get(d.dayNumber)
          const examOpen = ex && (director || ex.state !== 'locked')
          const examLabel = ex
            ? `${ex.slot.kind === 'final' ? 'Final exam' : ex.slot.kind === 'mega' ? 'Mega exam' : 'Exam'} after day ${ex.slot.dayNumber}${ex.attempt ? ` · ${percent(ex.attempt.score, ex.attempt.total)}%` : ex.state === 'open' ? ' · open now' : ex.state === 'missed' ? ' · missed' : ' · not open yet'}`
            : ''
          const examBar = ex && (
            <span
              className={cn(
                'block w-full rounded-full transition-[height]',
                ex.slot.kind === 'window' ? 'h-7' : 'h-9',
                ex.state === 'taken' && 'bg-[#f2b705]',
                ex.state === 'open' && 'bg-white ring-2 ring-[#f2b705]',
                ex.state === 'missed' && 'bg-[#e0705f]',
                ex.state === 'locked' && 'border border-white/25 bg-transparent',
                examOpen && 'group-hover:bg-white',
              )}
            />
          )
          return (
            <Fragment key={d.dayNumber}>
              {open ? (
                <Link href={`${dayBase}/${d.dayNumber}`} title={label} aria-label={label} className={cn(hit, 'flex-1')}>
                  {dayBar}
                </Link>
              ) : (
                <span title={label} className="flex h-9 flex-1 items-end">
                  {dayBar}
                </span>
              )}
              {ex &&
                (examOpen ? (
                  <Link href={`${examBase}/${ex.examId}`} title={examLabel} aria-label={examLabel} className={cn(hit, 'flex-[1.6]')}>
                    {examBar}
                  </Link>
                ) : (
                  <span title={examLabel} className="flex h-9 flex-[1.6] items-end">
                    {examBar}
                  </span>
                ))}
            </Fragment>
          )
        })}
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-[11px] text-white/50">
        <span>Day 1</span>
        <span className="flex items-center gap-3">
          <span className="st-num text-white/80">
            {done} of {PROGRAMME_DAYS} done
          </span>
          <span className="hidden items-center gap-1 sm:flex">
            <span className="h-3 w-1.5 rounded-full bg-[#f2b705]" /> tall = exam
          </span>
        </span>
        <span>Day {PROGRAMME_DAYS}</span>
      </div>
    </div>
  )
}

function HeroStat({ label, value, sub, href }: { label: string; value: React.ReactNode; sub: string; href?: string }) {
  const body = (
    <>
      <span className="block text-[11px] font-medium tracking-[0.1em] text-white/50 uppercase">{label}</span>
      <span className="st-display st-num mt-1 block text-2xl sm:text-3xl">{value}</span>
      <span className="block text-xs text-white/55">{sub}</span>
    </>
  )
  return href ? (
    <Link href={href} className="block px-3 first:pl-0 hover:[&>span:nth-child(2)]:text-[#f2b705] sm:px-6">
      {body}
    </Link>
  ) : (
    <div className="px-3 first:pl-0 sm:px-6">{body}</div>
  )
}

function Panel({ id, icon: Icon, title, aside, children, footer }: { id?: string; icon: typeof Trophy; title: string; aside?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section id={id} className="st-glass scroll-mt-20 p-4 sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-3 sm:mb-4">
        <h2 className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[#14153b] text-[#f2b705]">
            <Icon className="size-4" aria-hidden />
          </span>
          <span className="st-display text-xl">{title}</span>
        </h2>
        {aside && <span className="st-num text-xs text-muted-foreground">{aside}</span>}
      </div>
      {children}
      {footer && <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">{footer}</p>}
    </section>
  )
}

/** One ranked person: place, initials, name with a bar against the leader, and the value. */
function Ranked({ place, name, value, share, you }: { place: number; name: string; value: React.ReactNode; share: number; you?: boolean }) {
  return (
    <li className={cn('flex items-center gap-3 rounded-xl px-2 py-2 sm:px-2.5 sm:py-2.5', you && 'bg-[#f2b705]/12')}>
      <span className="st-num w-4 shrink-0 text-center text-xs font-semibold text-muted-foreground">{place}</span>
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold',
          you ? 'bg-[#14153b] text-[#f2b705]' : 'bg-muted text-foreground',
          place <= 3 && cn('ring-2 ring-offset-2 ring-offset-white', PLACE_RING[place - 1]),
        )}
      >
        {you ? 'Y' : initialOf(name)}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-sm', you ? 'font-bold' : 'font-medium')}>{you ? 'You' : name}</span>
        <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-muted">
          <span className={cn('block h-full rounded-full', you ? 'bg-[#f2b705]' : 'bg-[#14153b]/70')} style={{ width: `${Math.max(4, Math.round(share * 100))}%` }} />
        </span>
      </span>
      <span className="st-num shrink-0 text-sm font-semibold">{value}</span>
    </li>
  )
}

function Goal({ href, title, detail, value, max, done }: { href: string; title: string; detail: string; value: number; max: number; done?: boolean }) {
  const pct = Math.min(100, Math.round((value / Math.max(1, max)) * 100))
  return (
    <Link href={href} className="st-glass block p-3.5 transition-colors hover:border-[#14153b]/25 sm:p-4">
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold">{title}</span>
        {done ? (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#f2b705] text-[#14153b]">
            <Check className="size-3.5" aria-label="Done" />
          </span>
        ) : (
          <span className="st-num shrink-0 text-xs text-muted-foreground">{detail}</span>
        )}
      </span>
      <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-muted">
        <span className={cn('block h-full rounded-full', done ? 'bg-[#f2b705]' : 'bg-[#2757b8]')} style={{ width: `${pct}%` }} />
      </span>
    </Link>
  )
}

/**
 * Smart Topics home. The heart of it is the DAY: an ink panel with today's topic and the whole 90-day
 * journey as a strip, then the ten-day sheet. The speed run and the weekly leaderboard sit side by side
 * as ranked lists. Deliberately calm — no levels, quests, glow or animation.
 */
export function HomeBoard({ journey, revision = [], studentAnalyses }: { journey: Journey; revision?: RevisionQuestion[]; /** Director only: every student's analysis, picked one at a time. */ studentAnalyses?: StudentAnalysis[] }) {
  const { links, currentDay, today, streak, ranking, exams, next, readCount, weekDone, revisionCount, speedRun, dayLog } = journey
  // Everything lives on this one screen, so these are anchors on it (back from any day lands here).
  const records: Record<number, DayRecord> = Object.fromEntries(dayLog.map((d) => [d.dayNumber, { score: d.score, total: d.total, studySeconds: d.studySeconds, notesSaved: d.notesSaved }]))
  const started = currentDay >= 1
  const openExam = exams.find((e) => e.state === 'open')
  const lastTaken = [...exams].reverse().find((e) => e.attempt)
  const lastPct = lastTaken?.attempt ? percent(lastTaken.attempt.score, lastTaken.attempt.total) : null
  const mine = ranking.mine
  const readiness = next ? journey.days.filter((d) => d.dayNumber >= next.slot.coversFrom && d.dayNumber <= next.slot.coversTo) : []
  const readyDone = readiness.filter((d) => d.state === 'read').length
  // The focus is always the day. If there is no "today" (everything is finished), point at the latest day.
  const focusDay = today ?? (started ? journey.days[Math.min(currentDay, PROGRAMME_DAYS) - 1] : null)
  const leaders = [...ranking.top, ...(ranking.me ? [ranking.me] : [])]
  const topPoints = Math.max(1, ...leaders.map((r) => r.points))
  const analysis = journey.director
    ? null
    : analyse({
        currentDay,
        days: journey.days.map((d) => {
          const log = dayLog.find((l) => l.dayNumber === d.dayNumber)
          return { dayNumber: d.dayNumber, done: d.state === 'read', score: log?.score ?? null, total: log?.total ?? null, studySeconds: log?.studySeconds ?? null, notesSaved: log?.notesSaved ?? false }
        }),
        exams: exams.map((e) => ({ dayNumber: e.slot.dayNumber, kind: e.slot.kind, state: e.state, attempt: e.attempt })),
      })
  // Quiet outlined buttons beside "Start": jump to your rank on the leaderboard, and to My analysis.
  const ranked = mine && mine.points > 0
  const ghost = 'inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 px-3 text-sm sm:h-11 sm:px-4 font-semibold text-white transition-colors hover:border-white/40 hover:bg-white/10'
  const heroLinks = (
    <>
      <a href="#rank" className={ghost}>
        <Trophy className="size-4 text-[#f2b705]" aria-hidden />
        {ranked ? (
          <>
            My rank <span className="st-num rounded-md bg-[#f2b705] px-1.5 py-0.5 text-xs font-bold text-[#14153b]">#{mine.rank}</span>
          </>
        ) : (
          'Leaderboard'
        )}
      </a>
      {(analysis || studentAnalyses) && (
        <a href="#analysis" className={ghost}>
          <BarChart3 className="size-4 text-[#f2b705]" aria-hidden /> {analysis ? 'My analysis' : 'Analysis'}
        </a>
      )}
    </>
  )
  const slowest = Math.max(1, ...(speedRun?.top.map((r) => r.seconds) ?? [1]))

  return (
    <div className="space-y-5 sm:space-y-8">
      <header>
        <p className="text-xs font-semibold tracking-[0.14em] text-[#2757b8] uppercase">90-day programme</p>
        <h1 className="st-display mt-1 text-3xl leading-tight sm:text-5xl">Smart Topics</h1>
      </header>

      {/* Today */}
      <section className="st-hero p-5 sm:p-9">
        {started && focusDay && (
          <span aria-hidden className="st-display st-num pointer-events-none absolute -top-6 right-4 -z-10 hidden text-[13rem] leading-none text-white/[0.06] sm:block">
            {pad(focusDay.dayNumber)}
          </span>
        )}
        <p className="text-xs font-semibold tracking-[0.14em] text-[#f2b705] uppercase">
          {journey.director ? 'Latest day' : focusDay && focusDay.dayNumber < currentDay ? 'Up next · catch up' : 'Today'}
          {started && focusDay ? ` · Day ${focusDay.dayNumber}` : ''}
        </p>
        {started && focusDay ? (
          <>
            <h2 className="st-display mt-2 max-w-2xl text-2xl leading-[1.15] sm:mt-3 sm:text-5xl">{focusDay.title ?? 'Topic coming soon'}</h2>
            <p className="mt-3 hidden max-w-md text-sm text-white/65 sm:block">Read the notes, then pass the quick check to finish the day.</p>
            <div className="mt-4 flex flex-wrap items-center gap-2 sm:mt-7 sm:gap-2.5">
              <Link href={`${links.dayBase}/${focusDay.dayNumber}`} className="st-start">
                {journey.director ? 'Open the day' : journey.doneToday && focusDay.state !== 'behind' ? 'Open again' : 'Start today'} <ArrowRight className="size-4" aria-hidden />
              </Link>
              {heroLinks}
            </div>
          </>
        ) : (
          <>
            <h2 className="st-display mt-3 text-3xl leading-tight sm:text-5xl">Opens {formatDate(journey.enrolment.startsOn)}</h2>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">{heroLinks}</div>
          </>
        )}

        <div className="mt-5 sm:mt-9">
          <JourneyStrip days={journey.days} exams={journey.exams} done={readCount} dayBase={links.dayBase} examBase={links.examBase} director={journey.director} />
        </div>

        {!journey.director && (
          <div className="mt-4 grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 pt-4 sm:mt-7 sm:pt-5">
            <HeroStat label="In a row" value={streak} sub={streak === 1 ? 'day' : 'days'} />
            <HeroStat href="#rank" label="This week" value={mine && mine.points > 0 ? `#${mine.rank}` : '–'} sub={mine && mine.points > 0 ? `${mine.points} points` : 'finish a day'} />
            <HeroStat
              href={lastTaken ? `${links.examBase}/${lastTaken.examId}` : undefined}
              label="Last exam"
              value={lastPct !== null ? `${lastPct}%` : '–'}
              sub={lastPct !== null ? `day ${lastTaken!.slot.dayNumber}` : next ? `in ${next.state === 'open' ? next.daysLeft : next.daysUntil}d` : 'none yet'}
            />
          </div>
        )}
      </section>

      {/* An open exam */}
      {openExam && !journey.director && (
        <Link
          href={`${links.examBase}/${openExam.examId}`}
          className="flex items-center gap-4 rounded-2xl border border-[#f2b705]/60 bg-[#f2b705]/10 px-5 py-4 transition-colors hover:bg-[#f2b705]/20"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f2b705] text-[#14153b]">
            <ClipboardCheck className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">{openExam.slot.title} is open</span>
            <span className="block text-xs text-muted-foreground">
              {openExam.daysLeft} {openExam.daysLeft === 1 ? 'day' : 'days'} left to take it
            </span>
          </span>
          <ArrowRight className="size-5 shrink-0" aria-hidden />
        </Link>
      )}

      {/* The 90 days, ten at a time */}
      <section id="plan" className="scroll-mt-20">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2 sm:mb-4">
          <h2 className="st-display text-xl sm:text-2xl">{journey.director ? 'The 90 days' : 'My 90 days'}</h2>
          <p className="st-num text-xs text-muted-foreground">
            {journey.director ? `${journey.days.filter((d) => d.hasNotes).length} of ${PROGRAMME_DAYS} ready` : `${readCount} finished · ${dayLog.filter((d) => d.notesSaved).length} with my notes`}
          </p>
        </div>
        <JourneyPlan days={journey.days} exams={journey.exams} currentDay={journey.currentDay} startsOn={journey.enrolment.startsOn} dayBase={links.dayBase} examBase={links.examBase} director={journey.director} records={records} />
      </section>

      {revision.length > 0 && (
        <div id="revise" className="scroll-mt-20">
          <RevisionCard questions={revision} />
        </div>
      )}

      {/* My analysis: read in place, above the boards */}
      {analysis && <MyAnalysis analysis={analysis} />}
      {!analysis && studentAnalyses && <StudentAnalysisPicker students={studentAnalyses} />}

      {/* Speed run + leaderboard */}
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
        {speedRun && (
          <Panel
            icon={Timer}
            title="Speed run"
            aside={`Day ${speedRun.dayNumber}`}
            footer={speedRun.mineSeconds !== null ? `Your time: ${formatStudyTime(speedRun.mineSeconds)}` : speedRun.top[0] ? `Fastest so far: ${formatStudyTime(speedRun.top[0].seconds)}` : 'Quicker passes rank higher'}
          >
            {speedRun.top.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nobody has finished this topic yet.</p>
            ) : (
              <ol className="space-y-1">
                {speedRun.top.map((r, i) => (
                  <Ranked key={i} place={i + 1} name={r.name} value={formatStudyTime(r.seconds)} share={r.seconds / slowest} you={r.mine} />
                ))}
              </ol>
            )}
          </Panel>
        )}

        <Panel
          id="rank"
          icon={Trophy}
          title="Leaderboard"
          aside={`This week · ${ranking.total} ${ranking.total === 1 ? 'student' : 'students'}`}
          footer={mine && mine.points > 0 ? (ranking.rival ? `${ranking.rival.gap} points behind ${ranking.rival.name}` : 'You are first this week') : undefined}
        >
          {leaders.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Finish a day to appear here.</p>
          ) : (
            <ol className="space-y-1">
              {leaders.map((r) => (
                <Ranked key={r.id} place={r.rank} name={r.name} value={r.points} share={r.points / topPoints} you={r.id === mine?.id} />
              ))}
            </ol>
          )}
        </Panel>
      </div>

      {/* This week */}
      {!journey.director && (
        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="st-display text-xl sm:text-2xl">This week</h2>
            {revisionCount > 0 && (
              <Link href="#revise" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2757b8]">
                <RotateCcw className="size-3.5" aria-hidden /> Revise now
              </Link>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
            <Goal href="#plan" title={`Finish ${WEEKLY_GOAL} days`} detail={`${Math.min(weekDone, WEEKLY_GOAL)} / ${WEEKLY_GOAL}`} value={weekDone} max={WEEKLY_GOAL} done={weekDone >= WEEKLY_GOAL} />
            {revisionCount > 0 && <Goal href="#revise" title="Go over missed questions" detail={`${revisionCount} left`} value={0} max={revisionCount} />}
            {next && readiness.length > 0 && <Goal href="#plan" title={`Ready for the day ${next.slot.dayNumber} exam`} detail={`${readyDone} / ${readiness.length} days`} value={readyDone} max={readiness.length} done={readyDone === readiness.length} />}
          </div>
        </section>
      )}
    </div>
  )
}
