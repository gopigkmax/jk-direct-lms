import { Fragment } from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'
import { Banner, CardTitle, Donut, PC, Sym, btnGhost, btnMain, card as box, tint } from '@/components/porcelain/ui'
import { cn } from '@/lib/utils'
import type { Journey, RevisionQuestion, StudentAnalysis } from '@/modules/mentorship/application/use-cases'
import { JourneyPlan, type DayRecord } from './journey-plan'
import { RevisionCard } from './revision-card'
import { percent } from '@/modules/mentorship/application/use-cases'
import { formatStudyTime, type Medal } from '@/modules/mentorship/domain/gamification'
import { MedalBadge, StreakFire } from './badges'
import { PROGRAMME_DAYS, dateOfDay } from '@/modules/mentorship/domain/schedule'
import { classSummary } from '@/modules/mentorship/domain/class-summary'
import { formatDate } from './format'
import { BAND, MyAnalysis } from './my-analysis'
import { StudentAnalysisPicker } from './student-analysis-picker'
import { Fold } from './fold'
import { analyse } from '@/modules/mentorship/domain/analysis'

const WEEKLY_GOAL = 5
/** Ranks show once this many students are on the board. */
const MIN_RANKED = 3
/** Gold, silver and bronze for the top three initials. */
const PLACE = ['#ffc53d', '#c9d3e6', '#ffb893'] as const

const initialOf = (name: string) => (name.trim()[0] ?? '?').toUpperCase()

function Card({ id, title, icon, color, aside, children, footer, className }: { id?: string; title: string; icon: string; color: string; aside?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={cn(box, 'flex min-h-0 scroll-mt-28 flex-col gap-2.5 p-4 max-sm:gap-2 max-sm:p-3 sm:p-5', className)}>
      <CardTitle icon={<Sym name={icon} />} color={color} title={title} right={aside && <span className="shrink-0 text-xs font-semibold text-fg-2 tabular-nums">{aside}</span>} />
      {children}
      {footer && <p className="mt-auto text-xs font-medium text-fg-2">{footer}</p>}
    </section>
  )
}

/** One ranked person: place, initial, name and the value. */
function Ranked({ place, name, value, you, medal, streak = 0 }: { place: number; name: string; value: React.ReactNode; you?: boolean; medal?: Medal | null; streak?: number }) {
  return (
    <li className="flex min-h-8 items-center gap-2.5 rounded-xl px-2" style={you ? { background: tint(PC.tan, 14) } : undefined}>
      <span className="w-4 shrink-0 text-center text-xs font-bold text-fg-2 tabular-nums">{place}</span>
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold" style={{ background: place <= 3 ? PLACE[place - 1] : tint(PC.em, 16), color: place <= 3 ? '#161320' : undefined }}>
        {initialOf(name)}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="truncate text-[13px] font-semibold">{you ? 'You' : name}</span>
        <StreakFire streak={streak} />
      </span>
      {medal && <MedalBadge medal={medal} />}
      <span className="shrink-0 text-[13px] font-extrabold tabular-nums">{value}</span>
    </li>
  )
}

function Goal({ href, title, detail, value, max, done }: { href: string; title: string; detail: string; value: number; max: number; done?: boolean }) {
  const pct = Math.min(100, Math.round((value / Math.max(1, max)) * 100))
  return (
    <Link href={href} className={cn(box, 'block p-4 transition hover:opacity-85 max-sm:p-3')}>
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm font-bold">{title}</span>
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
function AnalysisCard({ analysis, cls, director }: { analysis: ReturnType<typeof analyse> | null; cls: ReturnType<typeof classSummary> | null; director: boolean }) {
  const band = analysis?.band ? BAND[analysis.band] : null
  const color = band?.colour ?? PC.em
  return (
    <Card title={director ? 'Student analysis' : 'My analysis'} icon="monitoring" color={PC.em} aside={<a href="#analysis-more" className="font-extrabold hover:underline" style={{ color: PC.em }}>Full analysis</a>} className="col-span-2 lg:col-span-1">
      {director ? (
        <div className="grid gap-1.5 max-sm:grid-cols-2 max-sm:gap-1">
          <Fact label="Regular" value={cls?.regular ?? '–'} color={PC.em} />
          <Fact label="Attention" value={cls?.needsAttention ?? '–'} color={PC.rose} />
          <Fact label="Attendance" value={cls?.avgAttendance != null ? `${cls.avgAttendance}%` : '–'} color={PC.sky} />
          <Fact label="Performance" value={cls?.avgScore ?? '–'} color={PC.tan} />
        </div>
      ) : (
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
      )}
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
  revision = [],
  studentAnalyses,
}: {
  journey: Journey
  revision?: RevisionQuestion[]
  /** Director only: every student's analysis, picked one at a time. */
  studentAnalyses?: StudentAnalysis[]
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
  // Four rows fit the card: the top four, or the top three and you.
  const leaders = ranking.me ? [...ranking.top.slice(0, 3), ranking.me] : ranking.top.slice(0, 4)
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
  const examIn = next ? (next.state === 'open' ? `Exam open, ${next.daysLeft} ${next.daysLeft === 1 ? 'day' : 'days'} left` : `Next exam in ${next.daysUntil} ${next.daysUntil === 1 ? 'day' : 'days'}`) : null

  return (
    <div className="space-y-4 max-sm:space-y-2.5">
      <div className="grid gap-3 max-sm:gap-2.5 sm:grid-cols-2 xl:h-[15.5rem] xl:grid-cols-[minmax(0,1fr)_19rem_18rem] xl:gap-4">
        <Banner
          className="sm:col-span-2 xl:col-span-1"
          eyebrow={started ? `${director ? 'Latest day, ' : 'Day '}${Math.min(currentDay, PROGRAMME_DAYS)} of ${PROGRAMME_DAYS} · ${dateLine}` : '90-day programme'}
          title={started && focusDay ? (focusDay.title ?? 'Topic coming soon') : `Opens ${formatDate(startsOn)}`}
          sub={!director && focusDay && focusDay.dayNumber < currentDay ? `Catch up on day ${focusDay.dayNumber}` : undefined}
          facts={examIn ? [{ icon: <Sym name="event" />, text: examIn }] : undefined}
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
                <a href="#analysis-more" className={btnGhost}>
                  {director ? 'Analysis' : 'My analysis'}
                </a>
              )}
            </>
          }
        />

        {/* Where things stand */}
        <Card title={director ? 'Class today' : `My ${PROGRAMME_DAYS} days`} icon={director ? 'groups' : 'task_alt'} color={PC.em}>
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

      {/* Below the days: the analysis, then the leaderboard and speed run: three boxes in a row on desktop, two side by side under the analysis on phones */}
      <div className="grid grid-cols-2 gap-3 max-sm:gap-2.5 lg:grid-cols-3">
        <AnalysisCard analysis={analysis} cls={cls} director={director} />
        <Card id="rank" className={speedRun ? undefined : "col-span-2 lg:col-span-1"} title="Leaderboard" icon="trophy" color={PC.tan} aside={`${ranking.total} ${ranking.total === 1 ? 'student' : 'students'}`} footer={ranked ? (ranking.rival ? `${ranking.rival.gap} points behind ${ranking.rival.name}` : 'You are first overall') : undefined}>
          {leaders.length === 0 ? (
            <p className="flex flex-1 items-center justify-center py-4 text-center text-sm font-medium text-fg-2">Finish a day to appear here.</p>
          ) : (
            <ol className="grid gap-0.5">
              {leaders.map((r) => (
                <Ranked key={r.id} place={r.rank} name={r.name} value={r.points} you={r.id === mine?.id} streak={r.streak} />
              ))}
            </ol>
          )}
        </Card>
        {speedRun && (
        <Card
          title={`Speed run · day ${speedRun.dayNumber}`}
          icon="military_tech"
          color={PC.rose}
          footer={speedRun.mineSeconds !== null ? `Your time: ${formatStudyTime(speedRun.mineSeconds)}` : undefined}
        >
          {speedRun.top.length === 0 ? (
            <p className="py-3 text-center text-sm font-medium text-fg-2">Nobody has finished this topic yet.</p>
          ) : (
            <ol className="grid gap-0.5">
              {speedRun.top.slice(0, 4).map((r, i) => (
                <Ranked key={i} place={i + 1} name={r.name} value={formatStudyTime(r.seconds)} you={r.mine} medal={r.medal} streak={r.streak} />
              ))}
            </ol>
          )}
        </Card>
        )}
      </div>

      {/* This week */}
      {!director && (
        <div className="grid gap-3 sm:grid-cols-3">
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

      {/* The full analysis, folded to keep the board short */}
      {(analysis || studentAnalyses) && (
        <Fold id="analysis-more" title={director ? 'Student analysis' : 'My full analysis'} sub={director ? `${studentAnalyses?.length ?? 0} ${studentAnalyses?.length === 1 ? 'student' : 'students'}` : undefined}>
          {analysis ? <MyAnalysis analysis={analysis} /> : <StudentAnalysisPicker students={studentAnalyses ?? []} />}
        </Fold>
      )}
    </div>
  )
}
