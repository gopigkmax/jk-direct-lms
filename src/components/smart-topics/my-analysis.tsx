import { TrendingDown, TrendingUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Donut, PC, tint } from '@/components/porcelain/ui'
import { WEIGHTS, type Analysis, type ExamPoint, type PerformanceBand } from '@/modules/mentorship/domain/analysis'
import { formatStudyTime } from '@/modules/mentorship/domain/gamification'

export const BAND: Record<PerformanceBand, { label: string; colour: string; note: string }> = {
  excellent: { label: 'Excellent', colour: '#0e9f6e', note: 'Steady every day and strong in the exams. Keep it up.' },
  'on-track': { label: 'On track', colour: '#0b7a55', note: 'Good rhythm. A few more full days will lift you higher.' },
  'needs-attention': { label: 'Needs attention', colour: '#e8741f', note: 'Some days or exams were missed. Catch up on the days marked red.' },
  'falling-behind': { label: 'Falling behind', colour: '#d23c66', note: 'Several days are pending. Finish today, then clear the missed days.' },
}

const panel = 'min-w-0 rounded-3xl border border-border bg-surface p-4'

const examName = (kind: string, day: number) => (kind === 'final' ? 'Final' : kind === 'mega' ? `Mega ${day}` : `D${day}`)

/** One part of the score: its value, how much it counts and the numbers behind it. */
function Part({ label, weight, value, detail, color }: { label: string; weight: number; value: number | null; detail: string; color: string }) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-bold">
          {label} <span className="text-[11px] font-semibold text-fg-2">· {weight * 100}%</span>
        </span>
        <span className="text-base font-extrabold tabular-nums">{value === null ? '–' : `${value}%`}</span>
      </div>
      <span className="mt-1 block h-2 overflow-hidden rounded-full" style={{ background: tint(color, 14) }}>
        <span className="block h-full rounded-full" style={{ width: `${value ?? 0}%`, background: color }} />
      </span>
      <span className="mt-1 block text-[11.5px] font-medium text-fg-2">{detail}</span>
    </li>
  )
}

/** One exam as a column: the bar is the percentage; a missed or still-open exam says so. */
function ExamBar({ exam }: { exam: ExamPoint }) {
  const color = exam.pct === null ? (exam.state === 'missed' ? PC.rose : PC.sky) : exam.pct >= 70 ? PC.em : exam.pct >= 50 ? PC.tan : PC.rose
  return (
    <li className="flex w-11 shrink-0 flex-col items-center gap-1 first:mr-auto">
      <span className="text-[11px] font-bold tabular-nums" style={exam.pct === null ? { color } : undefined}>
        {exam.pct !== null ? `${exam.pct}%` : exam.state === 'missed' ? 'Missed' : 'Open'}
      </span>
      <span className="flex h-20 w-full items-end overflow-hidden rounded-xl" style={{ background: tint(color, 12) }}>
        <span className="block w-full rounded-xl" style={{ height: `${exam.pct ?? 0}%`, background: color }} />
      </span>
      <span className="text-[11px] font-semibold whitespace-nowrap text-fg-2">{examName(exam.kind, exam.dayNumber)}</span>
    </li>
  )
}

/**
 * The analysis, read in place (nothing here navigates): the score and its band beside the four parts
 * that make it up, then the recent days and the exams. It draws no card around itself: the fold has
 * one. The layout follows its own width, so it also works beside the director's student list.
 */
export function MyAnalysis({ analysis: a, title = 'My analysis', header }: { analysis: Analysis; title?: string; header?: React.ReactNode }) {
  const band = a.band ? BAND[a.band] : null
  // Missed days older than the strip below; the ones inside it are already red there.
  const earlier = a.recent.length > 0 ? a.missedDays.filter((n) => n < a.recent[0].dayNumber) : a.missedDays
  const color = band?.colour ?? PC.em
  return (
    <section id="analysis" aria-labelledby="my-analysis" className="@container min-w-0 scroll-mt-28 space-y-3">
      <h2 id="my-analysis" className="sr-only">
        {title}
      </h2>
      {header}

      <div className="grid gap-3 @2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex flex-col items-center justify-center rounded-3xl p-4 text-center" style={{ background: tint(color, 10) }}>
          <Donut pct={a.score ?? 0} color={color} className="w-36">
            <span className="block text-4xl font-extrabold tabular-nums">{a.score ?? '–'}</span>
            <span className="block text-[11px] font-semibold text-fg-2">out of 100</span>
          </Donut>
          {band ? (
            <>
              <span className="mt-3 rounded-full px-3 py-1 text-xs font-extrabold text-white" style={{ background: band.colour }}>
                {band.label}
              </span>
              <p className="mt-2 max-w-xs text-xs leading-relaxed font-medium text-fg-2">{band.note}</p>
            </>
          ) : (
            <p className="mt-3 text-xs font-medium text-fg-2">The reading starts on day 1.</p>
          )}
        </div>

        <ul className={cn(panel, 'grid content-center gap-3')}>
          <Part label="Attendance" weight={WEIGHTS.attendance} value={a.attendancePct} color={PC.em} detail={a.elapsed > 0 ? `${a.attended} of ${a.elapsed} days · ${a.missed} missed` : 'Not started'} />
          <Part label="Exams" weight={WEIGHTS.exams} value={a.examPct} color={PC.sky} detail={a.examPct === null ? 'No result yet' : 'Average, missed exams count as 0'} />
          <Part label="Quick checks" weight={WEIGHTS.quickCheck} value={a.quickCheckPct} color={PC.tan} detail={a.quickCheckPct === null ? 'None taken yet' : 'Right answers'} />
          <Part label="Notes" weight={WEIGHTS.notes} value={a.notesPct} color={PC.rose} detail={`${a.notesSaved} ${a.notesSaved === 1 ? 'day' : 'days'} saved${a.avgStudySeconds !== null ? ` · ${formatStudyTime(a.avgStudySeconds)} a day` : ''}`} />
        </ul>
      </div>

      <div className="grid gap-3 @2xl:grid-cols-2">
        <div className={panel}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">{a.recent.length > 0 ? `Last ${a.recent.length} days` : 'Days'}</h3>
            <span className="flex items-center gap-3 text-[11.5px] font-semibold text-fg-2">
              <span className="flex items-center gap-1">
                <span className="size-2.5 rounded-full" style={{ background: PC.em }} /> done
              </span>
              <span className="flex items-center gap-1">
                <span className="size-2.5 rounded-full" style={{ background: PC.rose }} /> missed
              </span>
            </span>
          </div>
          {a.recent.length === 0 ? (
            <p className="py-4 text-center text-xs font-medium text-fg-2">The programme has not started.</p>
          ) : (
            <ol className="grid grid-cols-7 gap-1.5">
              {a.recent.map((r) => (
                <li
                  key={r.dayNumber}
                  title={`Day ${r.dayNumber} · ${r.mark}`}
                  aria-label={`Day ${r.dayNumber}, ${r.mark}`}
                  className={cn('flex h-9 items-center justify-center rounded-xl text-xs font-bold tabular-nums', r.mark === 'done' && 'text-white', r.mark === 'today' && 'bg-night text-on-night')}
                  style={r.mark === 'done' ? { background: PC.em } : r.mark === 'missed' ? { background: tint(PC.rose, 18), color: PC.rose } : undefined}
                >
                  {r.dayNumber}
                </li>
              ))}
            </ol>
          )}
          {earlier.length > 0 && <p className="mt-3 text-xs font-medium text-fg-2">Also missed earlier: day {earlier.join(', ')}</p>}
        </div>

        <div className={panel}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Exams</h3>
            {a.examTrend !== null && a.examTrend !== 0 && (
              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums" style={{ color: a.examTrend > 0 ? PC.em : PC.rose, background: tint(a.examTrend > 0 ? PC.em : PC.rose) }}>
                {a.examTrend > 0 ? <TrendingUp className="size-3.5" aria-hidden /> : <TrendingDown className="size-3.5" aria-hidden />}
                {a.examTrend > 0 ? '+' : ''}
                {a.examTrend} since last
              </span>
            )}
          </div>
          {a.exams.length === 0 ? (
            <p className="py-4 text-center text-xs font-medium text-fg-2">The first exam comes after day 5.</p>
          ) : (
            // Newest first in the DOM and reversed on screen, so a long run opens scrolled to the latest.
            <ol className="flex flex-row-reverse gap-2 overflow-x-auto pb-1">
              {[...a.exams].reverse().map((e) => (
                <ExamBar key={e.dayNumber} exam={e} />
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  )
}
