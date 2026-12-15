'use client'

import { useRef, useState } from 'react'
import { CalendarCheck, CheckSquareOffset, Crown, Exam, Timer, X } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { card, tint } from '@/components/porcelain/ui'
import { MyAnalysis } from '@/components/smart-topics/my-analysis'
import type { StudentAnalysis } from '@/modules/mentorship/application/use-cases'
import { bandFor } from '@/modules/mentorship/domain/analysis'
import { classParts, classSummary, examAverages, hardestDays, type ExamAverage } from '@/modules/mentorship/domain/class-summary'
import { formatStudyTime } from '@/modules/mentorship/domain/gamification'
import { BAND_LOOK } from './band-look'

/** How many days the board shows. */
const SPAN = 14
const MISSED = '#dc2f2f'
/** Gold, silver and bronze for the top three places. */
const PLACE = ['#ffc53d', '#c9d3e6', '#ffb893'] as const

const scoreColour = (pct: number) => BAND_LOOK[bandFor(pct)].colour
const examName = (e: ExamAverage) => (e.kind === 'final' ? 'Final exam' : e.kind === 'mega' ? `Mega ${e.dayNumber}` : `Day ${e.dayNumber} exam`)

function Kpi({ icon: Icon, label, value, colour }: { icon: React.ElementType; label: string; value: string; colour: string }) {
  return (
    <li className={cn(card, 'flex min-w-0 items-center gap-3 p-3')}>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: colour }}>
        <Icon className="size-[22px]" weight="fill" aria-hidden />
      </span>
      <span className="min-w-0">
        <b className="block truncate text-xl leading-tight font-extrabold tabular-nums">{value}</b>
        <span className="block truncate text-xs font-semibold text-fg-2">{label}</span>
      </span>
    </li>
  )
}

/** One student's day: the quiz score in its colour, a red cross when missed, an orange ring for today. */
function DayCell({ student, day }: { student: StudentAnalysis; day: number }) {
  const a = student.analysis
  const base = 'flex h-9 w-full min-w-8 items-center justify-center rounded-lg text-[12px] font-extrabold tabular-nums'
  if (day > a.elapsed) return <span className={cn(base, 'bg-[var(--jk-track)] opacity-40')} aria-label={`Day ${day}: to come`} />
  if (a.missedDays.includes(day)) {
    return (
      <span className={base} style={{ background: tint(MISSED, 16), color: MISSED }} aria-label={`Day ${day}: missed`}>
        <X className="size-3.5" weight="bold" aria-hidden />
      </span>
    )
  }
  if (day === a.elapsed && a.recent.at(-1)?.mark === 'today') return <span className={cn(base, 'ring-2 ring-[#f2b705] ring-inset')} aria-label={`Day ${day}: today, not saved yet`} />
  const log = student.log?.find((d) => d.dayNumber === day)
  const pct = log?.total ? ((log.score ?? 0) / log.total) * 100 : null
  return (
    <span className={cn(base, 'text-white')} style={{ background: pct === null ? 'var(--pc-em)' : scoreColour(pct) }} aria-label={`Day ${day}: ${pct === null ? 'saved' : `quiz ${log?.score} of ${log?.total}`}`}>
      {pct === null ? '✓' : log?.score}
    </span>
  )
}

/**
 * Smart Topics for staff, built around the daily habit (the Students tab is the sheet of everything):
 * today's figures, a day-by-day board ranked by points, the exams, and the topics to go over again.
 * A name opens that student's full card.
 */
export function SmartBoard({ students, dayTitles }: { students: StudentAnalysis[]; dayTitles: Record<number, string> }) {
  const [id, setId] = useState<string | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const cls = classSummary(students)
  const parts = classParts(students)
  const exams = examAverages(students)
  const hard = hardestDays(students)
  const current = students.find((s) => s.enrolmentId === id)

  const latest = Math.max(0, ...students.map((s) => s.analysis.elapsed))
  const first = Math.max(1, latest - SPAN + 1)
  // Newest first, so today is on screen without scrolling.
  const days = Array.from({ length: latest ? latest - first + 1 : 0 }, (_, i) => latest - i)
  const ranked = [...students].sort((a, b) => (b.standing?.points ?? 0) - (a.standing?.points ?? 0) || a.name.localeCompare(b.name))
  const times = students.flatMap((s) => s.analysis.avgStudySeconds ?? [])

  if (students.length === 0) return <p className={cn(card, 'p-6 text-center text-sm font-semibold text-fg-2')}>No students yet</p>

  const open = (key: string) => {
    setId(key)
    dialog.current?.showModal()
  }

  return (
    <div className="space-y-2.5">
      <ul className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Kpi icon={CalendarCheck} label="Saved today" value={`${cls.doneToday} of ${cls.started}`} colour="#1e3a8a" />
        <Kpi icon={CheckSquareOffset} label="Quiz average" value={parts.quickCheck === null ? '–' : `${parts.quickCheck}%`} colour="#f2b705" />
        <Kpi icon={Exam} label="Exam average" value={parts.exams === null ? '–' : `${parts.exams}%`} colour="#0f766e" />
        <Kpi icon={Timer} label="Time a day" value={times.length ? formatStudyTime(Math.round(times.reduce((a, b) => a + b, 0) / times.length)) : '–'} colour="#f0507b" />
      </ul>

      {/* Day by day: who saved each topic, and how they scored */}
      <section className={cn(card, 'overflow-hidden')}>
        <h2 className="px-3 pt-3 pb-1 text-[15px] font-extrabold sm:px-4">Day by day</h2>
        {days.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm font-semibold text-fg-2">Starts on day 1</p>
        ) : (
          <div className="max-h-[60dvh] overflow-auto px-1 pb-2">
            <table className="w-full border-separate border-spacing-x-[3px] border-spacing-y-[3px] tabular-nums">
              <thead className="sticky top-0 z-20 bg-[var(--jk-card)] text-[11px] font-bold text-fg-2">
                <tr>
                  <th scope="col" className="sticky left-0 z-10 bg-[var(--jk-card)] py-1 pl-2 text-left">
                    Rank
                  </th>
                  {days.map((d) => (
                    <th key={d} scope="col" title={dayTitles[d]} className="py-1 text-center">
                      {d}
                    </th>
                  ))}
                  <th scope="col" className="px-2 text-right">
                    Points
                  </th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((s, i) => {
                  const points = s.standing?.points ?? 0
                  return (
                    <tr key={s.enrolmentId}>
                      <th scope="row" className="sticky left-0 z-10 bg-[var(--jk-card)] pr-1 text-left">
                        <button type="button" onClick={() => open(s.enrolmentId)} className="flex h-9 items-center gap-2 pl-1 hover:underline">
                          <span className="flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold" style={points > 0 && i < 3 ? { background: PLACE[i], color: '#161320' } : { background: 'var(--jk-track)' }}>
                            {i + 1}
                          </span>
                          <span className="max-w-24 truncate text-[13px] font-bold sm:max-w-40">{s.name}</span>
                        </button>
                      </th>
                      {days.map((d) => (
                        <td key={d}>
                          <DayCell student={s} day={d} />
                        </td>
                      ))}
                      <td className="px-2 text-right text-[13px] font-extrabold">{points}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid items-start gap-2.5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* Each exam: the class average, how many sat it and who topped */}
        <section className={cn(card, 'p-3 sm:p-4')}>
          <h2 className="mb-2 text-[15px] font-extrabold">Exams</h2>
          {exams.length === 0 ? (
            <p className="py-4 text-center text-sm font-semibold text-fg-2">First after day 5</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {[...exams]
                .reverse()
                .slice(0, 6)
                .map((e) => {
                  const colour = e.average === null ? '#888e9b' : scoreColour(e.average)
                  return (
                    <li key={e.dayNumber} className="flex items-center gap-3 rounded-2xl p-2.5" style={{ background: tint(colour, 10) }}>
                      <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl text-base font-extrabold text-white tabular-nums" style={{ background: colour }}>
                        {e.average === null ? '–' : `${e.average}%`}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-extrabold">{examName(e)}</span>
                        <span className="block text-[11.5px] font-semibold text-fg-2 tabular-nums">
                          {e.sat} of {e.of} sat
                        </span>
                        {e.top && (
                          <span className="flex items-center gap-1 text-[11.5px] font-bold">
                            <Crown className="size-3.5 shrink-0 text-[#c99a06]" weight="fill" aria-label="Top scorer" />
                            <span className="truncate">{e.top}</span>
                          </span>
                        )}
                      </span>
                    </li>
                  )
                })}
            </ul>
          )}
        </section>

        {/* The topics the class scored lowest on */}
        <section className={cn(card, 'p-3 sm:p-4')}>
          <h2 className="mb-2 text-[15px] font-extrabold">Topics to revisit</h2>
          {hard.length === 0 ? (
            <p className="py-4 text-center text-sm font-semibold text-fg-2">No quiz scores yet</p>
          ) : (
            <ul className="space-y-1.5">
              {hard.map((d) => (
                <li key={d.dayNumber} className="rounded-xl bg-canvas px-3 py-1.5">
                  <span className="flex items-baseline justify-between gap-2 text-[13px] font-bold">
                    <span className="truncate">
                      Day {d.dayNumber}
                      {dayTitles[d.dayNumber] ? ` · ${dayTitles[d.dayNumber]}` : ''}
                    </span>
                    <b className="shrink-0 tabular-nums" style={{ color: scoreColour(d.average) }}>
                      {d.average}%
                    </b>
                  </span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[var(--jk-track)]">
                    <span className="block h-full rounded-full" style={{ width: `${d.average}%`, background: scoreColour(d.average) }} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <dialog ref={dialog} aria-label={current ? `Analysis of ${current.name}` : 'Analysis'} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()} className="m-auto max-h-[94dvh] w-[min(64rem,calc(100vw-1rem))] max-w-none overflow-y-auto rounded-3xl bg-transparent p-0 text-fg backdrop:bg-black/55">
        {current && (
          <div className="relative">
            <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="absolute top-2 right-2 z-10 flex size-9 items-center justify-center rounded-full bg-night text-on-night">
              <X className="size-4" weight="bold" aria-hidden />
            </button>
            <div className="[&_#analysis>div:first-child]:pr-11">
              <MyAnalysis title={`Analysis of ${current.name}`} name={current.name} analysis={current.analysis} averages={exams} standing={current.standing} log={current.log} />
            </div>
          </div>
        )}
      </dialog>
    </div>
  )
}
