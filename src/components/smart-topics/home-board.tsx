import { Fragment } from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'
import { Banner, CardTitle, Donut, PC, Sym, btnGhost, btnMain, card as box, tint } from '@/components/porcelain/ui'
import { cn } from '@/lib/utils'
import type { Journey, RevisionQuestion, StudentAnalysis } from '@/modules/mentorship/application/use-cases'
import { JourneyPlan, type DayRecord } from './journey-plan'
import { RevisionCard } from './revision-card'
import { percent } from '@/modules/mentorship/application/use-cases'
import { PROGRAMME_DAYS, dateOfDay } from '@/modules/mentorship/domain/schedule'
import { classSummary } from '@/modules/mentorship/domain/class-summary'
import { formatDate } from './format'
import { BAND } from './my-analysis'
import { MessyCard, type MessyUpdate } from './messy-card'
import { PodiumCard, SpeedRunCard } from './race-cards'
import type { SetupTask } from '@/modules/mentorship/domain/setup'
import { analyse } from '@/modules/mentorship/domain/analysis'

const WEEKLY_GOAL = 5
/** Ranks show once this many students are on the board. */
const MIN_RANKED = 3
function Card({ id, title, icon, color, aside, children, footer, className }: { id?: string; title: string; icon: string; color: string; aside?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={cn(box, 'flex min-h-0 scroll-mt-28 flex-col gap-2.5 p-4 max-sm:gap-2 max-sm:p-3 sm:p-5', className)}>
      <CardTitle icon={<Sym name={icon} />} color={color} title={title} right={aside && <span className="shrink-0 text-xs font-semibold text-fg-2 tabular-nums">{aside}</span>} />
      {children}
      {footer && <p className="mt-auto text-xs font-medium text-fg-2">{footer}</p>}
    </section>
  )
}

function Goal({ href, title, detail, value, max, done }: { href: string; title: string; detail: string; value: number; max: number; done?: boolean }) {
  const pct = Math.min(100, Math.round((value / Math.max(1, max)) * 100))
  return (
    <Link href={href} className={cn(box, 'block p-4 transition hover:opacity-85 max-sm:flex max-sm:flex-col max-sm:justify-between max-sm:p-2.5')}>
      <span className="flex items-start justify-between gap-2 max-sm:flex-col max-sm:gap-1">
        <span className="text-sm font-bold max-sm:text-[11px] max-sm:leading-tight">{title}</span>
        {done ? (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full text-white" style={{ background: PC.em }}>
            <Check className="size-3.5" aria-label="Done" />
          </span>
        ) : (
          <span className="shrink-0 text-xs font-semibold text-fg-2 tabular-nums">{detail}</span>
        )}
      </span>
      <span className="mt-2.5 block h-2 overflow-hidden rounded-full" style={{ background: tint(PC.em, 14) }}>
        <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: PC.em }} />
      </span>
    </Link>
  )
}

/** A small figure beside the ring. */
function AnalysisCard({ analysis }: { analysis: ReturnType<typeof analyse> | null }) {
  const band = analysis?.band ? BAND[analysis.band] : null
  const color = band?.colour ?? PC.em
  return (
    <Card className="max-sm:hidden" title="My analysis" icon="monitoring" color={PC.em} aside={<Link href="/progress" className="font-extrabold hover:underline" style={{ color: PC.em }}>Full analysis</Link>}>
        <div className="flex min-h-0 flex-1 items-center gap-3">
          <div className="flex shrink-0 flex-col items-center gap-1.5">
            <Donut pct={analysis?.score ?? 0} color={color} className="w-24">
              <span className="block text-2xl font-extrabold tabular-nums">{analysis?.score ?? '–'}</span>
              <span className="block text-[10px] font-semibold text-fg-2">of 100</span>
            </Donut>
            {band && (
              <span className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold text-white" style={{ background: band.colour }}>
                {band.label}
              </span>
            )}
          </div>
          <div className="grid min-w-0 flex-1 gap-1.5 max-sm:gap-1">
            <Fact label="Attendance" value={analysis?.attendancePct != null ? `${analysis.attendancePct}%` : '–'} color={PC.em} />
            <Fact label="Exams" value={analysis?.examPct != null ? `${analysis.examPct}%` : '–'} color={PC.sky} />
            <Fact label="Quick checks" value={analysis?.quickCheckPct != null ? `${analysis.quickCheckPct}%` : '–'} color={PC.tan} />
          </div>
        </div>
    </Card>
  )
}

function Fact({ label, value, color }: { label: string; value: React.ReactNode; color: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl px-3 py-1 max-sm:px-2" style={{ background: tint(color, 12) }}>
      <span className="text-[12px] font-semibold max-sm:truncate max-sm:text-[11px]">{label}</span>
      <span className="text-base font-extrabold tabular-nums">{value}</span>
    </div>
  )
}

/**
 * Smart Topics home in the Porcelain look. The first screen: today's topic on the green banner, where
 * things stand (the class for staff, your own days for a student), the leaderboard, and the 90 days ten
 * at a time. Under it: the speed run, this week's goals, revision and the full analysis (folded).
 */
export function HomeBoard({
  journey,
  setup,
  revision = [],
  studentAnalyses,
  classProgress = false,
}: {
  /** Staff: the next thing to fill in. */
  setup?: SetupTask
  journey: Journey
  revision?: RevisionQuestion[]
  /** Director only: every student's analysis, picked one at a time. */
  studentAnalyses?: StudentAnalysis[]
  /** Director only: may open the class's Progress; without it, links go to this programme's own student list. */
  classProgress?: boolean
}) {
  const { links, currentDay, today, streak, ranking, exams, next, readCount, weekDone, revisionCount, speedRun, dayLog, director } = journey
  const startsOn = journey.enrolment.startsOn
  const records: Record<number, DayRecord> = Object.fromEntries(dayLog.map((d) => [d.dayNumber, { score: d.score, total: d.total, studySeconds: d.studySeconds, notesSaved: d.notesSaved }]))
  const started = currentDay >= 1
  const lastTaken = [...exams].reverse().find((e) => e.attempt)
  const lastPct = lastTaken?.attempt ? percent(lastTaken.attempt.score, lastTaken.attempt.total) : null
  const mine = ranking.mine
  const readiness = next ? journey.days.filter((d) => d.dayNumber >= next.slot.coversFrom && d.dayNumber <= next.slot.coversTo) : []
  const readyDone = readiness.filter((d) => d.state === 'read').length
  const focusDay = today ?? (started ? journey.days[Math.min(currentDay, PROGRAMME_DAYS) - 1] : null)
  // The top three, and you under them when you are further down.
  const leaders = ranking.me ? [...ranking.top, ranking.me] : ranking.top
  const missedDays = director ? [] : journey.days.filter((d) => d.state === 'behind')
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
  // A rank means something only against a few classmates: #1 of one is not a win.
  const fewYet = ranking.total < MIN_RANKED
  const ranked = mine && mine.points > 0 && !fewYet
  const todayDate = dateOfDay(startsOn, Math.max(1, currentDay))
  const dateLine = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${todayDate}T00:00:00Z`))
  // Links into Progress keep the programme picked here.
  const inProgress = (tab: 'students' | 'smart') => (classProgress ? `/progress?tab=${tab}&p=${encodeURIComponent(journey.programme.id)}` : `/smart-topics/${journey.programme.id}/configure?tab=students`)
  // What Messy holds up today: one board per update, most urgent first.
  const updates: MessyUpdate[] = []
  const dayHref = focusDay ? `${links.dayBase}/${focusDay.dayNumber}` : '#plan'
  const examUpdate: MessyUpdate | null = !director && next && (next.state !== 'open' || next.questionCount > 0)
    ? {
        tag: next.state === 'open' ? 'Exam is open' : 'Next exam',
        big: next.state === 'open' ? `${next.daysLeft} ${next.daysLeft === 1 ? 'day' : 'days'} left` : `In ${next.daysUntil} ${next.daysUntil === 1 ? 'day' : 'days'}`,
        line: `After day ${next.slot.dayNumber}`,
        href: '#plan',
        label: 'See plan',
      }
    : null
  // Staff: what to fill in next, or a review once nothing is missing.
  const configure = `/smart-topics/${journey.programme.id}/configure`
  const setupUpdate: MessyUpdate | null = !setup
    ? null
    : setup.kind === 'topic'
      ? { tag: 'Next to do', big: `Day ${setup.dayNumber}`, line: 'Add the topic and quiz', href: `${configure}?tab=notes&day=${setup.dayNumber}`, label: 'Add topic' }
      : setup.kind === 'exam'
        ? { tag: 'Next to do', big: `Day ${setup.dayNumber} exam`, line: 'Add the question paper', href: `${configure}?tab=exams`, label: 'Add paper' }
        : { tag: 'All filled', big: 'Review', line: 'Check exams and quizzes', href: `${configure}?tab=exams`, label: 'Review', party: true }
  const byPoints = [...(studentAnalyses ?? [])].sort((a, b) => (b.standing?.points ?? 0) - (a.standing?.points ?? 0) || a.name.localeCompare(b.name))
  const star = byPoints[0]?.standing?.points ? byPoints[0] : null
  if (!started) {
    if (setupUpdate) updates.push(setupUpdate)
    updates.push({ tag: 'Get ready', big: formatDate(startsOn), line: `${PROGRAMME_DAYS} days begin`, href: '#plan', label: 'See plan' })
  } else if (director) {
    const left = (cls?.started ?? 0) - (cls?.doneToday ?? 0)
    if (cls?.started) updates.push({ tag: 'Today', big: left > 0 ? `${left} to go` : 'All done!', line: `${cls.doneToday} of ${cls.started} finished`, href: inProgress('smart'), label: 'See who', party: left <= 0 })
    if (setupUpdate) updates.push(setupUpdate)
    if (cls?.needsAttention) updates.push({ tag: 'Reminder', big: `${cls.needsAttention} slipping`, line: 'They need a nudge', href: inProgress('students'), label: 'Students' })
    if (star) updates.push({ tag: 'Star student', big: star.name, line: `${star.standing!.points} points`, href: classProgress ? `/progress/leaderboard?p=${encodeURIComponent(journey.programme.id)}` : inProgress('students'), label: 'Ranking', party: true })
  } else {
    if (today && today.state !== 'read') updates.push({ tag: 'Today', big: `Day ${today.dayNumber}`, line: 'Your topic is waiting', href: dayHref, label: 'Start' })
    if (missedDays.length > 0) updates.push({ tag: 'Reminder', big: `${missedDays.length} to catch up`, line: `Start with day ${missedDays[0].dayNumber}`, href: `${links.dayBase}/${missedDays[0].dayNumber}`, label: 'Open' })
    if (examUpdate) updates.push(examUpdate)
    if (streak > 1) updates.push({ tag: 'Streak', big: `${streak} days`, line: 'Keep it going!', href: '/progress', label: 'My progress' })
    if (ranking.move === 'up' && mine) updates.push({ tag: 'Well done', big: `#${mine.rank}`, line: 'You moved up', href: '#rank', label: 'Leaderboard', party: true })
    if (updates.length === 0) updates.push({ tag: 'Today', big: 'All done!', line: 'You are caught up', href: '/progress', label: 'My progress' })
  }
  if (updates.length === 0 && examUpdate) updates.push(examUpdate)

  return (
    <div className="space-y-4 max-sm:space-y-2.5">
      <div className="grid gap-3 max-sm:gap-2.5 sm:grid-cols-2 xl:h-[15.5rem] xl:grid-cols-[minmax(0,1fr)_19rem_18rem] xl:gap-4">
        <Banner
          className="sm:col-span-2 xl:col-span-1"
          eyebrow={started ? `${director ? 'Latest day, ' : 'Day '}${Math.min(currentDay, PROGRAMME_DAYS)} of ${PROGRAMME_DAYS} · ${dateLine}` : '90-day programme'}
          title={started && focusDay ? (focusDay.title ?? 'Topic coming soon') : `Opens ${formatDate(startsOn)}`}
          sub={!director && focusDay && focusDay.dayNumber < currentDay ? `Catch up on day ${focusDay.dayNumber}` : undefined}
          actions={
            <>
              {started && focusDay && (
                <Link href={`${links.dayBase}/${focusDay.dayNumber}`} className={btnMain}>
                  {director ? 'Open the day' : focusDay.state === 'read' ? 'Open again' : 'Start today'} <Sym name="arrow_forward" className="text-[18px]" />
                </Link>
              )}
              {director && started && focusDay ? (
                <Link href={`/smart-topics/${journey.programme.id}/day/${focusDay.dayNumber}/edit`} className={btnGhost}>
                  Edit notes and quiz
                </Link>
              ) : (
                <Link href={director ? inProgress('smart') : '/progress'} className={btnGhost}>
                  {director ? 'Analysis' : 'My analysis'}
                </Link>
              )}
            </>
          }
        />

        {/* Where things stand */}
        <Card title={director ? 'Class today' : `My ${PROGRAMME_DAYS} days`} icon={director ? 'groups' : 'task_alt'} color={PC.em} className={director ? undefined : 'max-sm:[&>*:first-child]:hidden'}>
          <div className="flex min-h-0 flex-1 items-center gap-3">
            <Donut pct={director ? (cls?.started ? (cls.doneToday / cls.started) * 100 : 0) : (readCount / PROGRAMME_DAYS) * 100} color={PC.em} className="w-28 shrink-0 max-sm:w-20">
              <span className="block text-2xl font-extrabold tabular-nums">{director ? (cls?.doneToday ?? 0) : readCount}</span>
              <span className="block text-[10px] font-semibold text-fg-2">{director ? `of ${cls?.started ?? 0} done` : 'days done'}</span>
            </Donut>
            <div className="grid min-w-0 flex-1 gap-1.5 max-sm:grid-cols-2 max-sm:gap-1">
              {director ? (
                <>
                  <Fact label="Regular" value={cls?.regular ?? '–'} color={PC.em} />
                  <Fact label="Attention" value={cls?.needsAttention ?? '–'} color={PC.rose} />
                  <Fact label="Attendance" value={cls?.avgAttendance != null ? `${cls.avgAttendance}%` : '–'} color={PC.sky} />
                  <Fact label="Performance" value={cls?.avgScore ?? '–'} color={PC.tan} />
                </>
              ) : (
                <>
                  <Fact label="In a row" value={streak} color={PC.tan} />
                  <Fact label="Missed" value={missedDays.length} color={PC.rose} />
                  <Fact label="Rank" value={ranked ? `#${mine.rank}` : '–'} color={PC.sky} />
                  <Fact label="Last exam" value={lastPct !== null ? `${lastPct}%` : '–'} color={PC.em} />
                </>
              )}
            </div>
          </div>
          {!director && lastTaken && (
            <Link href={`${links.examBase}/${lastTaken.examId}`} className="text-xs font-extrabold hover:underline" style={{ color: PC.em }}>
              See your last exam
            </Link>
          )}
        </Card>

        <MessyCard updates={updates} />
      </div>

      {/* The 90 days, ten at a time */}
      <section id="plan" className={cn(box, 'scroll-mt-24 p-3 sm:p-4')}>
        <CardTitle
          icon={<Sym name="menu_book" />}
          color={PC.sky}
          title={director ? 'The 90 days' : 'My 90 days'}
        />
        <div className="mt-2.5">
          <JourneyPlan days={journey.days} exams={exams} currentDay={currentDay} startsOn={startsOn} dayBase={links.dayBase} examBase={links.examBase} director={director} records={records} />
        </div>
      </section>

      {/* Below the days: a student's own analysis, then the leaderboard and speed run */}
      <div className="grid gap-3 lg:grid-cols-2">
        {!director && <AnalysisCard analysis={analysis} />}
        {/* The two scoreboards: side by side for staff, stacked beside a student's analysis. */}
        <div className={cn('grid min-w-0 gap-3', director && speedRun && 'lg:col-span-2 lg:grid-cols-2', director && !speedRun && 'lg:col-span-2')}>
          <PodiumCard rows={leaders} mine={director ? null : mine} total={director && mine?.points === 0 ? ranking.total - 1 : ranking.total} move={director ? undefined : ranking.move} rival={director ? null : ranking.rival} />
          {speedRun && <SpeedRunCard dayNumber={speedRun.dayNumber} top={speedRun.top} mineSeconds={speedRun.mineSeconds} start={director ? undefined : `${links.dayBase}/${speedRun.dayNumber}`} />}
        </div>
      </div>

      {/* This week */}
      {!director && (
        <div className="grid gap-3 max-sm:auto-cols-fr max-sm:grid-flow-col max-sm:gap-1.5 sm:grid-cols-3">
          <Goal href="#plan" title={`Finish ${WEEKLY_GOAL} days this week`} detail={`${Math.min(weekDone, WEEKLY_GOAL)} / ${WEEKLY_GOAL}`} value={weekDone} max={WEEKLY_GOAL} done={weekDone >= WEEKLY_GOAL} />
          {/* Stays on the board once cleared, ticked, rather than vanishing. */}
          {(revisionCount > 0 || readCount > 0) && (
            <Goal href={revisionCount > 0 ? '#revise' : '#plan'} title={revisionCount > 0 ? 'Go over missed questions' : 'Missed questions cleared'} detail={`${revisionCount} left`} value={revisionCount > 0 ? 0 : 1} max={1} done={revisionCount === 0} />
          )}
          {next && readiness.length > 0 && <Goal href="#plan" title={`Ready for the day ${next.slot.dayNumber} exam`} detail={`${readyDone} / ${readiness.length} days`} value={readyDone} max={readiness.length} done={readyDone === readiness.length} />}
        </div>
      )}


      {revision.length > 0 && (
        <div id="revise" className="scroll-mt-20">
          <RevisionCard questions={revision} />
        </div>
      )}
    </div>
  )
}
