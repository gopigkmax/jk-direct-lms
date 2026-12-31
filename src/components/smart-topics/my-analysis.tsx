import { CalendarCheck, CheckSquareOffset, Exam, Fire, NotePencil, Star, Timer, TrendDown, TrendUp, Trophy } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { PC, card, tint } from '@/components/porcelain/ui'
import { BAND_LOOK } from '@/components/progress/band-look'
import { bandFor, type Analysis, type ExamPoint, type PerformanceBand } from '@/modules/mentorship/domain/analysis'
import type { SavedDay, StudentStanding } from '@/modules/mentorship/application/use-cases'
import type { ExamAverage } from '@/modules/mentorship/domain/class-summary'
import { formatStudyTime } from '@/modules/mentorship/domain/gamification'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'

const NOTES: Record<PerformanceBand, string> = {
  excellent: 'Steady every day and strong in the exams. Keep it up.',
  'on-track': 'Good rhythm. A few more full days will lift you higher.',
  'needs-attention': 'Some days or exams were missed. Catch up on the days marked red.',
  'falling-behind': 'Several days are pending. Finish today, then clear the missed days.',
}
export const BAND = Object.fromEntries(Object.entries(BAND_LOOK).map(([k, v]) => [k, { ...v, note: NOTES[k as PerformanceBand] }])) as Record<PerformanceBand, { label: string; colour: string; note: string }>

const examName = (e: ExamPoint) => (e.kind === 'final' ? 'Final' : e.kind === 'mega' ? `Mega ${e.dayNumber}` : `Day ${e.dayNumber}`)

function Figure({ icon: Icon, label, value, detail, color }: { icon: React.ElementType; label: string; value: React.ReactNode; detail: string; color: string }) {
  return (
    <li className="min-w-0 rounded-2xl px-3 py-3 max-sm:px-0.5 max-sm:py-2 max-sm:text-center" style={{ background: tint(color, 10) }}>
      <span className="flex items-center gap-1.5 text-xs font-bold text-fg-2 max-sm:justify-center max-sm:text-[10.5px] max-sm:tracking-tight">
        <Icon className="size-[18px] shrink-0 max-sm:hidden" style={{ color }} weight="fill" aria-hidden />
        <span className="truncate">{label}</span>
      </span>
      <b className="mt-1 block text-[26px] leading-none font-extrabold tabular-nums max-sm:text-[15px] max-sm:tracking-tight max-sm:whitespace-nowrap">{value}</b>
      <span className="mt-1 block truncate text-[11.5px] font-semibold text-fg-2 tabular-nums max-sm:hidden">{detail}</span>
    </li>
  )
}

/** Every day of the programme as a numbered square. */
function DayMap({ a }: { a: Analysis }) {
  const missed = new Set(a.missedDays)
  const todayOpen = a.recent.at(-1)?.mark === 'today'
  return (
    <div className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
        <h3 className="text-sm font-extrabold">{PROGRAMME_DAYS} days</h3>
        <span className="flex gap-3 tabular-nums">
          <span style={{ color: PC.em }}>{a.attended} done</span>
          <span style={{ color: '#dc2f2f' }}>{a.missed} missed</span>
          <span className="text-fg-2">{Math.max(0, PROGRAMME_DAYS - a.elapsed)} to come</span>
        </span>
      </div>
      <ol className="grid grid-cols-15 gap-[3px] sm:gap-1">
        {Array.from({ length: PROGRAMME_DAYS }, (_, i) => {
          const n = i + 1
          const state = n > a.elapsed ? 'to come' : missed.has(n) ? 'missed' : n === a.elapsed && todayOpen ? 'today' : 'done'
          return (
            <li
              key={n}
              title={`Day ${n} · ${state}`}
              aria-label={`Day ${n}, ${state}`}
              className={cn(
                'flex h-6 items-center justify-center rounded-md text-[10px] font-bold tabular-nums sm:h-8 sm:rounded-lg sm:text-[11px]',
                state === 'done' && 'bg-[#1e3a8a] text-white',
                state === 'missed' && 'bg-[#dc2f2f] text-white',
                state === 'today' && 'ring-2 ring-[#f2b705] ring-inset',
                state === 'to come' && 'bg-[var(--jk-track)] text-fg-2',
              )}
            >
              {n}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** The last days they saved: the quiz score and how long it took. */
function SavedDays({ log }: { log: SavedDay[] }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-extrabold">Last saved days</h3>
      {log.length === 0 ? (
        <p className="rounded-xl bg-canvas px-3 py-4 text-center text-xs font-semibold text-fg-2">No day saved yet</p>
      ) : (
        <ul className="space-y-1">
          {log.map((d) => {
            const pct = d.total ? Math.round(((d.score ?? 0) / d.total) * 100) : null
            return (
              <li key={d.dayNumber} className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-1.5 text-[13px] font-bold tabular-nums">
                <span className="w-14 shrink-0">Day {d.dayNumber}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--jk-track)]">
                  <span className="block h-full rounded-full" style={{ width: `${pct ?? 0}%`, background: pct === null ? undefined : BAND_LOOK[bandFor(pct)].colour }} />
                </span>
                <span className="w-10 text-right">{d.total ? `${d.score}/${d.total}` : '–'}</span>
                <span className="w-12 text-right text-[11.5px] text-fg-2">{d.studySeconds != null ? formatStudyTime(d.studySeconds) : '–'}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Each exam that has opened: the score in its colour, with the class average beside it when known. */
function Exams({ a, averages }: { a: Analysis; averages?: ExamAverage[] }) {
  const up = (a.examTrend ?? 0) > 0
  const Trend = up ? TrendUp : TrendDown
  const average = new Map(averages?.map((e) => [e.dayNumber, e.average]))
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2">
        <h3 className="text-[13px] font-extrabold">Exams</h3>
        {!!a.examTrend && (
          <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums" style={{ color: up ? PC.em : '#dc2f2f' }}>
            <Trend className="size-3.5" weight="bold" aria-hidden />
            {up ? '+' : ''}
            {a.examTrend}
          </span>
        )}
      </div>
      {a.exams.length === 0 ? (
        <p className="text-xs font-semibold text-fg-2">First after day 5</p>
      ) : (
        // Newest first in the DOM and reversed on screen, so a long run opens scrolled to the latest.
        <ol className="flex flex-row-reverse justify-end gap-1.5 overflow-x-auto pb-0.5">
          {[...a.exams].reverse().map((e) => {
            const color = e.pct !== null ? BAND_LOOK[bandFor(e.pct)].colour : e.state === 'missed' ? '#dc2f2f' : PC.sky
            const cls = average.get(e.dayNumber)
            return (
              <li key={e.dayNumber} className="flex shrink-0 flex-col rounded-xl border-l-4 px-2.5 py-1" style={{ borderColor: color, background: tint(color, 9) }}>
                <span className="text-[10.5px] font-bold whitespace-nowrap text-fg-2">{examName(e)}</span>
                <b className="text-sm leading-tight tabular-nums" style={{ color }}>
                  {e.pct !== null ? `${e.pct}%` : e.state === 'missed' ? 'Missed' : 'Open'}
                </b>
                {cls != null && <span className="text-[10px] font-semibold whitespace-nowrap text-fg-2 tabular-nums">class {cls}%</span>}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

/**
 * The analysis on one card: the score in its colour, eight Smart Topics figures, every day of the
 * programme beside the exams and the last saved days.
 */
export function MyAnalysis({
  analysis: a,
  title = 'My analysis',
  name,
  averages,
  standing,
  log = [],
}: {
  analysis: Analysis
  title?: string
  name?: string
  /** The class average for each exam, for staff. */
  averages?: ExamAverage[]
  standing?: StudentStanding
  log?: SavedDay[]
}) {
  const band = a.band ? BAND[a.band] : null
  const color = band?.colour ?? '#5c6271'
  const medals = standing?.medals
  return (
    <section id="analysis" aria-label={title} className={cn(card, '@container min-w-0 scroll-mt-28 space-y-4 p-3 sm:p-5')}>
      <div className="flex items-center gap-3 sm:gap-4">
        <span className="flex size-16 shrink-0 flex-col items-center justify-center rounded-full text-white sm:size-20" style={{ background: color }}>
          <span className="text-2xl leading-none font-extrabold tabular-nums sm:text-3xl">{a.score ?? '–'}</span>
          <span className="text-[10px] font-bold opacity-85">of 100</span>
        </span>
        {/* The band sits under the name on a phone, at the far end from a tablet up, so a long name keeps its room. */}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div className="max-w-full min-w-0">
            <p className="truncate text-lg leading-tight font-extrabold">{name ?? 'Smart Topics'}</p>
            <p className="text-[13px] font-semibold text-fg-2 tabular-nums">{a.elapsed === 0 ? 'Not started' : `Day ${a.elapsed} of ${PROGRAMME_DAYS}`}</p>
          </div>
          {band && (
            <span className="shrink-0 rounded-full px-3 py-1 text-[13px] font-extrabold text-white sm:py-1.5" style={{ background: color }}>
              {band.label}
            </span>
          )}
        </div>
      </div>

      {/* Phones: all eight in two short rows, figure and name only. */}
      <ul className="grid grid-cols-2 gap-2 max-sm:grid-cols-4 max-sm:gap-1.5 @xl:grid-cols-4">
        <Figure icon={CalendarCheck} label="Attendance" value={a.attendancePct === null ? '–' : `${a.attendancePct}%`} color={PC.em} detail={`${a.attended} of ${a.elapsed} days`} />
        <Figure icon={Exam} label="Exams" value={a.examPct === null ? '–' : `${a.examPct}%`} color={PC.sky} detail={`${a.exams.filter((e) => e.pct !== null).length} of ${a.exams.length} taken`} />
        <Figure icon={CheckSquareOffset} label="Quick checks" value={a.quickCheckPct === null ? '–' : `${a.quickCheckPct}%`} color={PC.tan} detail={a.quickCheckPct === null ? 'None yet' : 'Right answers'} />
        <Figure icon={NotePencil} label="Notes" value={a.notesSaved} color={PC.rose} detail={a.notesPct === null ? 'Days with notes' : `${a.notesPct}% of days done`} />
        <Figure icon={Star} label="Points" value={standing?.points ?? '–'} color={PC.tan} detail="Smart Topics points" />
        <Figure icon={Trophy} label="Rank" value={standing?.rank ? `#${standing.rank}` : '–'} color={PC.em} detail={medals ? `${medals.gold} gold · ${medals.silver} silver · ${medals.bronze} bronze` : standing ? `of ${standing.of}` : 'No points yet'} />
        <Figure icon={Fire} label="Streak" value={standing?.streak ?? '–'} color={PC.rose} detail="Days in a row" />
        <Figure icon={Timer} label="Time a day" value={a.avgStudySeconds === null ? '–' : formatStudyTime(a.avgStudySeconds)} color={PC.sky} detail="Average study" />
      </ul>

      <div className="grid gap-4 @3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <DayMap a={a} />
        <div className="min-w-0 space-y-4">
          <Exams a={a} averages={averages} />
          <SavedDays log={log.slice(0, 6)} />
        </div>
      </div>
    </section>
  )
}
