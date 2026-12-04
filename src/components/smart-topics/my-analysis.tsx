import { CalendarCheck, CalendarX, ClipboardCheck, NotebookPen, Timer, TrendingDown, TrendingUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Analysis, PerformanceBand } from '@/modules/mentorship/domain/analysis'
import { formatStudyTime } from '@/modules/mentorship/domain/gamification'

export const BAND: Record<PerformanceBand, { label: string; colour: string; note: string }> = {
  excellent: { label: 'Excellent', colour: '#1f9d6b', note: 'Steady every day and strong in the exams. Keep it up.' },
  'on-track': { label: 'On track', colour: '#2757b8', note: 'Good rhythm. A few more full days will lift you higher.' },
  'needs-attention': { label: 'Needs attention', colour: '#d08a00', note: 'Some days or exams were missed. Catch up on the days marked red.' },
  'falling-behind': { label: 'Falling behind', colour: '#c2412d', note: 'Several days are pending. Finish today, then clear the missed days.' },
}

/** A half-circle meter, 0–100. */
function Meter({ value, colour }: { value: number | null; colour: string }) {
  const r = 80
  const len = Math.PI * r
  const filled = value === null ? 0 : (Math.max(0, Math.min(100, value)) / 100) * len
  return (
    <svg viewBox="0 0 200 112" className="w-full max-w-[15rem]" role="img" aria-label={value === null ? 'No reading yet' : `Performance ${value} out of 100`}>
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
    <div className="rounded-xl bg-muted/60 p-3.5">
      <span className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
        <Icon className="size-3.5" aria-hidden /> {label}
      </span>
      <span className="st-display st-num mt-1.5 block text-2xl leading-none">{value}</span>
      <span className="mt-1 block text-xs text-muted-foreground">{sub}</span>
      {bar !== undefined && (
        <span className="mt-2.5 block h-1 overflow-hidden rounded-full bg-white">
          <span className="block h-full rounded-full" style={{ width: `${bar ?? 0}%`, background: tone }} />
        </span>
      )}
    </div>
  )
}

const examName = (kind: string, day: number) => (kind === 'final' ? 'Final' : kind === 'mega' ? `Mega ${day}` : `D${day}`)

/**
 * "My analysis": one performance reading and the numbers behind it, read in place (nothing here
 * navigates). Attendance and missed days, the last fourteen days at a glance, quick-check and notes
 * habits, and each exam's percentage as a small bar chart.
 */
export function MyAnalysis({ analysis: a, title = 'My analysis', control }: { analysis: Analysis; title?: string; control?: React.ReactNode }) {
  const band = a.band ? BAND[a.band] : null
  return (
    <section id="analysis" aria-labelledby="my-analysis" className="st-glass scroll-mt-20 p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="my-analysis" className="st-display text-2xl">
            {title}
          </h2>
          {control}
        </div>
        <p className="text-xs text-muted-foreground">Attendance 40% · exams 30% · quick checks 20% · notes 10%</p>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-[15rem_1fr]">
        {/* The meter */}
        <div className="flex flex-col items-center text-center lg:border-r lg:border-border lg:pr-6">
          <Meter value={a.score} colour={band?.colour ?? 'var(--jk-line)'} />
          {band ? (
            <>
              <span className="mt-2 rounded-full px-3 py-1 text-xs font-bold" style={{ color: band.colour, background: `${band.colour}1a` }}>
                {band.label}
              </span>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{band.note}</p>
            </>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Your reading starts on day 1.</p>
          )}
        </div>

        <div className="min-w-0 space-y-5">
          {/* Figures */}
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
            <Figure icon={CalendarCheck} label="Attended" value={`${a.attended}`} sub={a.elapsed > 0 ? `of ${a.elapsed} days so far` : 'not started'} bar={a.attendancePct} tone="#1f9d6b" />
            <Figure icon={CalendarX} label="Missed" value={`${a.missed}`} sub={a.missed === 0 ? 'none — well done' : a.missed === 1 ? 'day to catch up' : 'days to catch up'} tone="#c2412d" />
            <Figure icon={ClipboardCheck} label="Quick checks" value={a.quickCheckPct === null ? '–' : `${a.quickCheckPct}%`} sub="right answers" bar={a.quickCheckPct} tone="#2757b8" />
            <Figure icon={NotebookPen} label="My notes" value={`${a.notesSaved}`} sub={a.avgStudySeconds !== null ? `days · ${formatStudyTime(a.avgStudySeconds)} avg/day` : 'days with notes'} bar={a.notesPct} tone="#f2b705" />
          </div>

          {/* Exactly which days are missed (still open to catch up) */}
          {a.missedDays.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold">
                Missed days <span className="font-normal text-muted-foreground">· {a.missedDays.length} not saved yet</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {a.missedDays.map((n) => (
                  <span key={n} className="st-num rounded-md bg-[#c2412d]/12 px-2 py-1 text-[11px] font-semibold text-[#c2412d]">
                    Day {n}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Consistency */}
          {a.recent.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold">Last {a.recent.length} days</span>
                <span className="flex items-center gap-3 text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <span className="size-2 rounded-full bg-[#1f9d6b]" /> done
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="size-2 rounded-full bg-[#c2412d]" /> missed
                  </span>
                </span>
              </div>
              <div className="flex gap-1">
                {a.recent.map((r) => (
                  <span
                    key={r.dayNumber}
                    title={`Day ${r.dayNumber} · ${r.mark === 'today' ? 'today' : r.mark}`}
                    className={cn(
                      'st-num flex h-7 flex-1 items-center justify-center rounded-md text-[10px] font-semibold',
                      r.mark === 'done' && 'bg-[#1f9d6b] text-white',
                      r.mark === 'missed' && 'bg-[#c2412d]/12 text-[#c2412d]',
                      r.mark === 'today' && 'border border-dashed border-[#14153b]/40 text-[#14153b]',
                    )}
                  >
                    {r.dayNumber}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Exams */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold">Exams</span>
              <span className="flex items-center gap-2 text-muted-foreground">
                {a.examPct !== null && <span className="st-num">Average {a.examPct}%</span>}
                {a.examTrend !== null && a.examTrend !== 0 && (
                  <span className={cn('st-num inline-flex items-center gap-0.5 font-semibold', a.examTrend > 0 ? 'text-[#1f9d6b]' : 'text-[#c2412d]')}>
                    {a.examTrend > 0 ? <TrendingUp className="size-3.5" aria-hidden /> : <TrendingDown className="size-3.5" aria-hidden />}
                    {a.examTrend > 0 ? '+' : ''}
                    {a.examTrend}
                  </span>
                )}
              </span>
            </div>
            {a.exams.length === 0 ? (
              <p className="rounded-xl bg-muted/60 px-3 py-4 text-center text-xs text-muted-foreground">Your first exam comes after day 5.</p>
            ) : (
              <div className="overflow-x-auto">
                <div className="flex h-32 min-w-max items-end gap-2 border-b border-border pb-1">
                  {a.exams.map((e) => (
                    <div key={e.dayNumber} className="flex w-10 flex-col items-center gap-1" title={`${examName(e.kind, e.dayNumber)} · ${e.pct !== null ? `${e.pct}%` : e.state}`}>
                      <span className="st-num text-[10px] font-semibold">{e.pct !== null ? `${e.pct}%` : e.state === 'missed' ? 'missed' : 'open'}</span>
                      <span
                        className={cn('w-6 rounded-t-md', e.pct !== null ? (e.pct >= 70 ? 'bg-[#1f9d6b]' : e.pct >= 50 ? 'bg-[#f2b705]' : 'bg-[#c2412d]') : e.state === 'missed' ? 'bg-[#c2412d]/20' : 'border border-dashed border-[#14153b]/30')}
                        style={{ height: `${Math.max(6, ((e.pct ?? (e.state === 'missed' ? 6 : 30)) / 100) * 88)}px` }}
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-1 flex min-w-max gap-2">
                  {a.exams.map((e) => (
                    <span key={e.dayNumber} className="w-10 text-center text-[10px] text-muted-foreground">
                      {examName(e.kind, e.dayNumber)}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
