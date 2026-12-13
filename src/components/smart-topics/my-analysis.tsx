import { CalendarCheck, CalendarX, ClipboardCheck, NotebookPen, Timer, TrendingDown, TrendingUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Analysis, PerformanceBand } from '@/modules/mentorship/domain/analysis'
import { formatStudyTime } from '@/modules/mentorship/domain/gamification'

export const BAND: Record<PerformanceBand, { label: string; colour: string; note: string }> = {
  excellent: { label: 'Excellent', colour: '#0e9f6e', note: 'Steady every day and strong in the exams. Keep it up.' },
  'on-track': { label: 'On track', colour: '#0b7a55', note: 'Good rhythm. A few more full days will lift you higher.' },
  'needs-attention': { label: 'Needs attention', colour: '#e8741f', note: 'Some days or exams were missed. Catch up on the days marked red.' },
  'falling-behind': { label: 'Falling behind', colour: '#d23c66', note: 'Several days are pending. Finish today, then clear the missed days.' },
}

/** A half-circle meter, 0–100. */
function Meter({ value, colour }: { value: number | null; colour: string }) {
  const r = 80
  const len = Math.PI * r
  const filled = value === null ? 0 : (Math.max(0, Math.min(100, value)) / 100) * len
  return (
    <svg viewBox="0 0 200 112" className="w-full max-w-[11rem]" role="img" aria-label={value === null ? 'No reading yet' : `Performance ${value} out of 100`}>
      <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="var(--jk-line)" strokeWidth="14" strokeLinecap="round" />
      <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke={colour} strokeWidth="14" strokeLinecap="round" strokeDasharray={`${filled} ${len}`} />
      <text x="100" y="88" textAnchor="middle" className="st-display" style={{ fontSize: 40, fill: 'var(--jk-ink)' }}>
        {value ?? '–'}
      </text>
      <text x="100" y="106" textAnchor="middle" style={{ fontSize: 11, fill: 'var(--jk-ink-2)' }}>
        out of 100
      </text>
    </svg>
  )
}

function Figure({ icon: Icon, label, value, sub, bar, tone = 'var(--jk-ink)' }: { icon: typeof Timer; label: string; value: string; sub: string; bar?: number | null; tone?: string }) {
  return (
    <div className="rounded-2xl bg-canvas px-3.5 py-3">
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        <Icon className="size-3.5" aria-hidden /> {label}
      </span>
      <span className="st-num mt-1 block text-2xl leading-none font-semibold">{value}</span>
      <span className="mt-1 block text-xs text-muted-foreground">{sub}</span>
      {bar !== undefined && (
        <span className="mt-2 block h-1 overflow-hidden rounded-full bg-surface">
          <span className="block h-full rounded-full" style={{ width: `${bar ?? 0}%`, background: tone }} />
        </span>
      )}
    </div>
  )
}

const examName = (kind: string, day: number) => (kind === 'final' ? 'Final' : kind === 'mega' ? `Mega ${day}` : `D${day}`)

/**
 * The analysis, read in place (nothing here navigates): the performance reading beside the four
 * figures, then the recent days and the exams side by side. It draws no card or title of its own on
 * screen: the fold around it has both.
 */
export function MyAnalysis({ analysis: a, title = 'My analysis', control }: { analysis: Analysis; title?: string; control?: React.ReactNode }) {
  const band = a.band ? BAND[a.band] : null
  // Missed days older than the strip below; the ones inside it are already red there.
  const earlier = a.recent.length > 0 ? a.missedDays.filter((n) => n < a.recent[0].dayNumber) : a.missedDays
  return (
    <section id="analysis" aria-labelledby="my-analysis" className="scroll-mt-28 space-y-3 p-1 sm:p-2">
      <h2 id="my-analysis" className="sr-only">
        {title}
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {control}
        <p className="ml-auto text-[11.5px] text-muted-foreground">Attendance 40% · exams 30% · quick checks 20% · notes 10%</p>
      </div>

      <div className="grid gap-3 lg:grid-cols-[15rem_minmax(0,1fr)]">
        {/* The meter */}
        <div className="flex flex-col items-center justify-center rounded-2xl bg-canvas px-4 py-3 text-center lg:row-span-2">
          <Meter value={a.score} colour={band?.colour ?? 'var(--jk-line)'} />
          {band ? (
            <>
              <span className="mt-2 rounded-full px-3 py-1 text-xs font-semibold" style={{ color: band.colour, background: `${band.colour}1a` }}>
                {band.label}
              </span>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{band.note}</p>
            </>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Your reading starts on day 1.</p>
          )}
        </div>

        {/* Figures */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Figure icon={CalendarCheck} label="Attended" value={`${a.attended}`} sub={a.elapsed > 0 ? `of ${a.elapsed} days so far` : 'not started'} bar={a.attendancePct} tone="#0e9f6e" />
          <Figure icon={CalendarX} label="Missed" value={`${a.missed}`} sub={a.missed === 0 ? 'none — well done' : a.missed === 1 ? 'day to catch up' : 'days to catch up'} tone="#d23c66" />
          <Figure icon={ClipboardCheck} label="Quick checks" value={a.quickCheckPct === null ? '–' : `${a.quickCheckPct}%`} sub="right answers" bar={a.quickCheckPct} tone="#0b7a55" />
          <Figure icon={NotebookPen} label="My notes" value={`${a.notesSaved}`} sub={a.avgStudySeconds !== null ? `days · ${formatStudyTime(a.avgStudySeconds)} avg/day` : 'days with notes'} bar={a.notesPct} tone="#ff8a3d" />
        </div>

        <div className="grid min-w-0 gap-3 xl:grid-cols-2">
          {/* Recent days */}
          <div className="min-w-0 rounded-2xl bg-canvas p-3.5">
            <div className="mb-2.5 flex items-center justify-between text-xs">
              <span className="font-semibold">{a.recent.length > 0 ? `Last ${a.recent.length} days` : 'Days'}</span>
              <span className="flex items-center gap-3 text-muted-foreground">
                <span className="flex items-center gap-1">
                  <span className="size-2 rounded-full bg-[#0e9f6e]" /> done
                </span>
                <span className="flex items-center gap-1">
                  <span className="size-2 rounded-full bg-[#d23c66]" /> missed
                </span>
              </span>
            </div>
            {a.recent.length === 0 ? (
              <p className="py-2 text-center text-xs text-muted-foreground">The programme has not started.</p>
            ) : (
              <div className="grid grid-cols-7 gap-1.5">
                {a.recent.map((r) => (
                  <span
                    key={r.dayNumber}
                    title={`Day ${r.dayNumber} · ${r.mark === 'today' ? 'today' : r.mark}`}
                    className={cn(
                      'st-num flex h-8 items-center justify-center rounded-full text-[11.5px] font-semibold',
                      r.mark === 'done' && 'bg-[#0e9f6e] text-white',
                      r.mark === 'missed' && 'bg-blush text-fg',
                      r.mark === 'today' && 'bg-night text-on-night',
                    )}
                  >
                    {r.dayNumber}
                  </span>
                ))}
              </div>
            )}
            {earlier.length > 0 && <p className="mt-2.5 text-xs text-muted-foreground">Also missed earlier: day {earlier.join(', ')}</p>}
          </div>

          {/* Exams */}
          <div className="min-w-0 rounded-2xl bg-canvas p-3.5">
            <div className="mb-2.5 flex items-center justify-between text-xs">
              <span className="font-semibold">Exams</span>
              <span className="flex items-center gap-2 text-muted-foreground">
                {a.examPct !== null && <span className="st-num">Average {a.examPct}%</span>}
                {a.examTrend !== null && a.examTrend !== 0 && (
                  <span className={cn('st-num inline-flex items-center gap-0.5 font-semibold', a.examTrend > 0 ? 'text-[#0e9f6e]' : 'text-[#d23c66]')}>
                    {a.examTrend > 0 ? <TrendingUp className="size-3.5" aria-hidden /> : <TrendingDown className="size-3.5" aria-hidden />}
                    {a.examTrend > 0 ? '+' : ''}
                    {a.examTrend}
                  </span>
                )}
              </span>
            </div>
            {a.exams.length === 0 ? (
              <p className="py-2 text-center text-xs text-muted-foreground">Your first exam comes after day 5.</p>
            ) : (
              <ul className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3">
                {a.exams.map((e) => (
                  <li key={e.dayNumber} className="flex items-center justify-between gap-2 rounded-full bg-surface py-1 pr-1 pl-3 text-xs font-semibold">
                    <span className="truncate">{examName(e.kind, e.dayNumber)}</span>
                    <span
                      className={cn(
                        'st-num shrink-0 rounded-full px-2 py-0.5 text-[11px]',
                        e.pct !== null ? (e.pct >= 70 ? 'bg-sage' : e.pct >= 50 ? 'bg-butter' : 'bg-blush') : e.state === 'missed' ? 'bg-blush' : 'bg-peri',
                      )}
                    >
                      {e.pct !== null ? `${e.pct}%` : e.state === 'missed' ? 'Missed' : 'Open'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
