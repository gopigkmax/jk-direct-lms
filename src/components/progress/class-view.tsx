import Link from 'next/link'
import { CalendarCheck, ChartLineUp, CheckSquareOffset, Gauge, UsersThree } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { inkOf, onColour } from '@/lib/readable'
import { Donut } from '@/components/porcelain/ui'
import { TaskArt } from '@/components/tasks/task-art'
import { bandFor, type PerformanceBand } from '@/modules/mentorship/domain/analysis'
import { classParts } from '@/modules/mentorship/domain/class-summary'
import type { ClassProgress } from '@/modules/progress/application/student-progress'
import { TASK_KINDS, isExamKind, type TaskKind } from '@/modules/tasks/domain/task'
import { BAND_LOOK } from './band-look'
import { ChartPlaceholder, Panel, PanelHead, TrendLine } from './progress-ui'
import { count, smartCells, type SheetRow } from './sheet-rows'
import { SmartBoard } from './smart-board'
import { StudentSheet } from './student-sheet'

const BANDS: PerformanceBand[] = ['excellent', 'on-track', 'needs-attention', 'falling-behind']
const GREEN = 'var(--pc-em)'

export const CLASS_TABS = [
  { key: 'average', label: 'Average', icon: Gauge },
  { key: 'activity', label: 'Activity', icon: CalendarCheck },
  { key: 'students', label: 'Students', icon: UsersThree },
  { key: 'smart', label: 'Smart Topics', icon: ChartLineUp },
  { key: 'tasks', label: 'Tasks', icon: CheckSquareOffset },
] as const
export type ClassTab = (typeof CLASS_TABS)[number]['key']

const dayMonth = (date: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
const pctText = (v: number | null) => (v === null ? '–' : `${v}%`)
const share = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0)

/** Short weekday for `n` days before `today` (YYYY-MM-DD). */
function weekdayBefore(today: string, n: number) {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return new Intl.DateTimeFormat('en-IN', { weekday: 'narrow', timeZone: 'UTC' }).format(d)
}

/** A ring with its figure inside and its name under it. */
function Ring({ pct, colour, figure, label, className }: { pct: number | null; colour: string; figure: React.ReactNode; label: string; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center gap-2 text-center', className)}>
      <Donut pct={pct ?? 0} color={colour} className="w-full max-w-20">
        <span className="block text-lg font-extrabold tabular-nums">{figure}</span>
      </Donut>
      <span className="text-[13px] leading-tight font-bold">{label}</span>
    </div>
  )
}

/**
 * The class for staff, one section at a time: the class average, the fortnight's activity, the students by colour,
 * Smart Topics and the weekly tasks. Pictures first; the words are only names and figures.
 */
export function ClassView({ data, today, tab }: { data: ClassProgress; today: string; tab: ClassTab }) {
  const { programme, programmes } = data
  const picked = programme && programmes.length > 1 ? `&p=${encodeURIComponent(programme.id)}` : ''

  return (
    <div className="space-y-2.5">
      <nav aria-label="Class sections" className="grid grid-cols-5 gap-1 rounded-3xl bg-surface p-1.5 shadow-soft">
        {CLASS_TABS.map((t) => {
          const on = t.key === tab
          return (
            <Link
              key={t.key}
              href={`/progress?tab=${t.key}${picked}`}
              aria-current={on ? 'page' : undefined}
              className={cn('flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-0.5 py-1.5 text-center text-[11px] leading-tight font-bold transition sm:flex-row sm:gap-2 sm:text-sm', on ? 'bg-night text-on-night' : 'text-[#606774] hover:bg-[#f4f8f6]')}
            >
              <t.icon className="size-5 shrink-0" weight={on ? 'fill' : 'duotone'} aria-hidden />
              {t.label}
            </Link>
          )
        })}
      </nav>

      {programmes.length > 1 && tab !== 'tasks' && (
        <div className="flex flex-wrap gap-2">
          {programmes.map((p) => (
            <Link
              key={p.id}
              href={`/progress?tab=${tab}&p=${encodeURIComponent(p.id)}`}
              aria-current={p.id === programme?.id ? 'true' : undefined}
              className={cn('inline-flex h-9 items-center rounded-full px-4 text-[13px] font-bold', p.id === programme?.id ? 'bg-[var(--pc-deep)] text-white' : 'bg-surface text-[#606774] shadow-soft')}
            >
              {p.title}
            </Link>
          ))}
        </div>
      )}

      {tab === 'average' && <Average data={data} picked={picked} />}
      {tab === 'activity' && <Activity data={data} today={today} picked={picked} />}
      {tab === 'students' && <Students data={data} picked={picked} />}
      {tab === 'smart' && <SmartBoard students={data.analyses} dayTitles={data.dayTitles} />}
      {tab === 'tasks' && <Tasks data={data} />}
    </div>
  )
}

/* ── class average ───────────────────────────────────────────────────────── */

function Average({ data, picked }: { data: ClassProgress; picked: string }) {
  const { summary: cls, analyses, students } = data
  const parts = classParts(analyses)
  const band = cls.avgScore !== null ? BAND_LOOK[bandFor(cls.avgScore)] : null
  const scored = BANDS.reduce((n, b) => n + cls.bands[b], 0)
  return (
    <div className="grid gap-3 sm:gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <Panel i={0} className="flex flex-col items-center justify-center gap-2 text-center sm:gap-3">
        <h2 className="text-[17px] font-semibold">Class average</h2>
        <Donut pct={cls.avgScore ?? 0} color={band?.colour ?? GREEN} className="w-28 lg:w-40">
          <span className="block text-4xl font-extrabold tabular-nums">{cls.avgScore ?? '–'}</span>
          <span className="block text-[11px] font-semibold text-fg-2">of 100</span>
        </Donut>
        {band && (
          <span className="rounded-full px-3 py-1 text-[13px] font-bold" style={{ background: band.colour, color: onColour(band.colour) }}>
            {band.label}
          </span>
        )}
        <p className="text-[13px] font-semibold text-fg-2">
          {cls.started} of {students.length} started
        </p>
      </Panel>

      <div className="grid gap-3 sm:gap-4">
        <Panel i={1}>
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4">
            <Ring pct={parts.attendance} colour={GREEN} figure={pctText(parts.attendance)} label="Attendance" />
            <Ring pct={parts.quickCheck} colour="#f2b705" figure={pctText(parts.quickCheck)} label="Quick checks" />
            <Ring pct={parts.exams} colour="#0f766e" figure={pctText(parts.exams)} label="Exams" />
            <Ring pct={parts.notes} colour="#f0507b" figure={pctText(parts.notes)} label="Notes saved" />
          </div>
        </Panel>

        <Panel i={2}>
          <div className="flex h-4 gap-[3px] overflow-hidden rounded-full bg-[#ebeef4]" role="img" aria-label={BANDS.map((b) => `${BAND_LOOK[b].label} ${cls.bands[b]}`).join(', ')}>
            {BANDS.filter((b) => cls.bands[b] > 0).map((b) => (
              <span key={b} style={{ flex: cls.bands[b], background: BAND_LOOK[b].colour }} />
            ))}
          </div>
          <Link href={`/progress?tab=students${picked}`} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {BANDS.map((b) => (
              <span key={b} className="flex flex-col items-center rounded-2xl py-3" style={{ background: `${BAND_LOOK[b].colour}17` }}>
                <b className="text-2xl leading-none font-extrabold tabular-nums" style={{ color: inkOf(BAND_LOOK[b].colour) }}>
                  {cls.bands[b]}
                </b>
                <span className="mt-1 text-[12px] font-bold">{BAND_LOOK[b].label}</span>
                <span className="text-[11px] font-semibold text-fg-2">{share(cls.bands[b], scored)}%</span>
              </span>
            ))}
          </Link>
        </Panel>
      </div>
    </div>
  )
}

/* ── class activity ──────────────────────────────────────────────────────── */

const MARK = { done: 'bg-[#1e3a8a]', missed: 'bg-[#f0507b]', today: 'bg-surface ring-2 ring-[#f2b705] ring-inset' } as const

function Activity({ data, today, picked }: { data: ClassProgress; today: string; picked: string }) {
  const { summary: cls, students } = data
  const peak = Math.max(1, cls.started, ...cls.activity)
  const begun = students.filter((s) => s.begun && s.analysis)
  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <Panel i={0}>
          <div className="grid grid-cols-3 gap-3 lg:grid-cols-1">
            <Ring pct={share(cls.doneToday, cls.started)} colour={GREEN} figure={`${cls.doneToday}/${cls.started}`} label="Done today" />
            <Ring pct={share(cls.regular, cls.started)} colour="#0f766e" figure={cls.regular} label="Regular" />
            <Ring pct={share(cls.needsAttention, cls.started)} colour="#dc2f2f" figure={cls.needsAttention} label="Need attention" />
          </div>
        </Panel>

        <Panel i={1} className="flex flex-col">
          <PanelHead title="Finished each day" />
          {cls.started === 0 ? (
            <ChartPlaceholder icon={CalendarCheck} title="Nothing to show yet" sub="Starts on day 1." />
          ) : (
            // Two weeks as a heat calendar: the deeper the green, the more of the class finished.
            <ol className="grid flex-1 grid-cols-7 content-center gap-1.5 sm:gap-2" aria-label={`Students who finished their day, last ${cls.activity.length} days, of ${cls.started}`}>
              {cls.activity.map((c, i) => {
                const last = i === cls.activity.length - 1
                const heat = c ? 18 + Math.round((c / peak) * 82) : 0
                return (
                  <li key={i} aria-label={`${weekdayBefore(today, cls.activity.length - 1 - i)}: ${c}`} className={cn('flex h-12 w-full flex-col items-center justify-center rounded-xl', heat > 55 && 'text-white', last && 'ring-[3px] ring-[#f2b705]')} style={{ background: heat ? `color-mix(in srgb, ${GREEN} ${heat}%, var(--jk-card))` : 'var(--jk-track)' }}>
                    <span className="text-[11px] font-semibold opacity-75">{weekdayBefore(today, cls.activity.length - 1 - i)}</span>
                    <b className="text-base leading-none tabular-nums">{c}</b>
                  </li>
                )
              })}
            </ol>
          )}
        </Panel>
      </div>

      {begun.length > 0 && (
        <Panel i={2}>
          <PanelHead title="Who did which day" />
          <ul className="space-y-1.5">
            {begun.map((s) => {
              const recent = s.analysis!.recent
              return (
                <li key={s.id}>
                  <Link href={`/progress?student=${encodeURIComponent(s.id)}${picked}`} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2 rounded-xl py-1 hover:bg-[#f4f8f6] sm:grid-cols-[11rem_minmax(0,1fr)] sm:px-2">
                    <span className="truncate text-[13px] font-bold">{s.name}</span>
                    <span className="grid grid-cols-14 gap-[3px] sm:gap-1" aria-label={`${recent.filter((r) => r.mark === 'done').length} of the last ${recent.length} days done`}>
                      {Array.from({ length: 14 - recent.length }, (_, i) => (
                        <span key={`pad${i}`} className="h-5 rounded-[5px] bg-[#f0f2f8] sm:h-6" />
                      ))}
                      {recent.map((r) => (
                        <span key={r.dayNumber} title={`Day ${r.dayNumber} · ${r.mark}`} className={cn('h-5 rounded-[5px] sm:h-6', MARK[r.mark])} />
                      ))}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}
    </div>
  )
}

/* ── students ────────────────────────────────────────────────────────────── */

function Students({ data, picked }: { data: ClassProgress; picked: string }) {
  const smart = new Map(data.analyses.map((a) => [a.appUserId, a]))
  const columns = [
    { key: 'score', label: 'Score' },
    { key: 'attendance', label: 'Attendance' },
    { key: 'days', label: 'Days done' },
    { key: 'exams', label: 'Exam avg' },
    { key: 'checks', label: 'Quick checks' },
    { key: 'tasks', label: 'Tasks this week' },
    { key: 'points', label: 'Points' },
    { key: 'streak', label: 'Streak' },
  ]
  const rows: SheetRow[] = data.students.map((s) => {
    const a = s.begun ? smart.get(s.id) : undefined
    return {
      id: s.id,
      name: s.name,
      band: a?.analysis.band ?? null,
      href: `/progress?student=${encodeURIComponent(s.id)}${picked}`,
      cells: { ...(a ? smartCells(a) : {}), tasks: { ...count(s.tasksDone), text: `${s.tasksDone}/${s.tasksTotal}` } },
      recent: a?.analysis.recent.map((r) => r.mark) ?? [],
    }
  })
  return <StudentSheet columns={columns} rows={rows} />
}

/* ── weekly tasks ────────────────────────────────────────────────────────── */

const KIND_LABEL: Record<TaskKind, string> = { current_affairs: 'Current affairs', maths: 'Maths', vocabulary: 'Vocabulary', exam: 'Weekly exam' }

function Tasks({ data }: { data: ClassProgress }) {
  const { weeks } = data
  const current = weeks.find((w) => w.tag === 'this')
  const history = weeks.slice(-8).map((w) => ({
    label: dayMonth(w.week.startsOn),
    pct: share(w.handedIn, w.expected),
  }))
  // Each kind of task over every week on the board. This week is still open, so it is left out once there is a past one.
  const past = weeks.filter((w) => w.tag !== 'this')
  const judged = past.length ? past : weeks
  // An exam no one has had yet has nothing to show.
  const kinds = TASK_KINDS.flatMap((kind) => {
    const all = judged.flatMap((w) => w.summaries.filter((s) => s.task.kind === kind && s.counts))
    if (all.length === 0) return []
    const scores = all.flatMap((s) => s.averagePercent ?? [])
    return [{
      kind,
      pct: share(
        all.reduce((n, s) => n + s.handedIn, 0),
        all.reduce((n, s) => n + s.students, 0),
      ),
      score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    }]
  })

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
        {(current?.summaries ?? []).map((s) => {
          const exam = isExamKind(s.task.kind)
          return (
            <Link key={s.task.id} href={`/tasks/${s.task.id}`} className="flex min-w-0 flex-col items-center gap-2 rounded-2xl bg-surface p-3 text-center shadow-soft transition hover:-translate-y-0.5">
              <span className="flex items-center gap-2 text-[13px] font-extrabold">
                <TaskArt kind={s.task.kind} className="size-6" /> {KIND_LABEL[s.task.kind]}
              </span>
              <Donut pct={share(s.handedIn, s.students)} color={GREEN} className="w-16">
                <span className="block text-sm font-extrabold tabular-nums">
                  {s.handedIn}/{s.students}
                </span>
              </Donut>
              <span className={cn('rounded-full px-2.5 py-1 text-[12px] font-bold', !exam && s.toCheck > 0 ? 'bg-[#fff2cc] text-[#7a5d00]' : 'bg-[#e9eefa] text-[#1b3380]')}>
                {!s.counts ? 'No questions yet' : exam ? `Average ${pctText(s.averagePercent)}` : s.toCheck > 0 ? `${s.toCheck} to check` : 'All checked'}
              </span>
            </Link>
          )
        })}
      </div>

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <Panel i={1}>
          <PanelHead title="Handed in, week by week" />
          <TrendLine points={history} label="Share handed in each week" />
        </Panel>

        <Panel i={2}>
          <PanelHead title="By task" />
          <ul className="space-y-3">
            {kinds.map((k) => (
              <li key={k.kind} className="flex items-center gap-3">
                <TaskArt kind={k.kind} className="size-9 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[13px] font-bold">
                      {KIND_LABEL[k.kind]}
                      {k.score !== null && <span className="ml-2 text-[11px] font-semibold text-fg-2">score {k.score}%</span>}
                    </span>
                    <b className="text-sm tabular-nums">{k.pct}%</b>
                  </span>
                  <span className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-[#ebeef4]">
                    <span className="block h-full rounded-full" style={{ width: `${k.pct}%`, background: GREEN }} />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
