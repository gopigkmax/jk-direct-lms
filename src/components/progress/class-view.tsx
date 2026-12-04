import Link from 'next/link'
import { CalendarCheck, Target, UsersThree, Warning } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { bandFor, type PerformanceBand } from '@/modules/mentorship/domain/analysis'
import type { ClassProgress } from '@/modules/progress/application/student-progress'
import { BAND_LOOK } from './band-look'
import { ClassStudentList, type StudentListRow } from './class-student-list'
import { ChartPlaceholder, EmptyNote, Panel, PanelHead, ScoreRing, StatTile } from './progress-ui'

const BANDS: PerformanceBand[] = ['excellent', 'on-track', 'needs-attention', 'falling-behind']

/** Short weekday for `n` days before `today` (YYYY-MM-DD). */
function weekdayBefore(today: string, n: number) {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' }).format(d)
}

/**
 * The whole class, for staff: the class average and today's figures, the last fortnight's activity,
 * how the class splits by band (with the best performers), then every student — each opens their own
 * progress (the picked programme stays on the links).
 */
export function ClassView({ data, today }: { data: ClassProgress; today: string }) {
  const { summary: cls, students, programme, programmes } = data
  const query = programme && programmes.length > 1 ? `&p=${encodeURIComponent(programme.id)}` : ''
  const avgBand = cls.avgScore !== null ? BAND_LOOK[bandFor(cls.avgScore)] : null
  const scored = BANDS.reduce((n, b) => n + cls.bands[b], 0)
  const peak = Math.max(1, cls.started, ...cls.activity)
  const rows: StudentListRow[] = students.map((s) => ({
    id: s.id,
    name: s.name,
    begun: s.begun,
    score: s.begun && s.analysis?.score != null ? Math.round(s.analysis.score) : null,
    band: s.begun ? (s.analysis?.band ?? null) : null,
    attendancePct: s.begun ? (s.analysis?.attendancePct ?? null) : null,
    recent: s.begun ? (s.analysis?.recent.map((r) => r.mark) ?? []) : [],
    tasksDone: s.tasksDone,
    tasksTotal: s.tasksTotal,
  }))

  return (
    <div className="space-y-5">
      {programmes.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {programmes.map((p) => (
            <Link
              key={p.id}
              href={`/progress?p=${encodeURIComponent(p.id)}`}
              aria-current={p.id === programme?.id ? 'page' : undefined}
              className={cn('inline-flex h-9 items-center rounded-full px-4 text-[13px] font-bold transition', p.id === programme?.id ? 'bg-[#14153b] text-white' : 'bg-white text-[#5f6178] shadow-[0_0_0_1px_#e6e8f0] hover:text-[#14153b]')}
            >
              {p.title}
            </Link>
          ))}
        </div>
      )}

      {/* The class at a glance */}
      <Panel i={0}>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
          <div className="flex items-center gap-5 lg:w-[22rem] lg:shrink-0">
            <ScoreRing value={cls.avgScore} colour="#5B6BC0" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold tracking-[0.14em] text-[#3c4a9e] uppercase">Class average</p>
              {avgBand ? (
                <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-extrabold" style={{ background: `${avgBand.colour}1a`, color: avgBand.colour }}>
                  <span className="size-2 rounded-full" style={{ background: avgBand.colour }} aria-hidden />
                  {avgBand.label}
                </span>
              ) : (
                <p className="mt-1 text-[15px] font-extrabold">No readings yet</p>
              )}
              <p className="mt-2 text-[13px] leading-snug text-[#5f6178]">
                {students.length} {students.length === 1 ? 'student' : 'students'}
                {programme ? ` · ${cls.started} started ${programme.title}` : ''}
              </p>
            </div>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-4">
            <StatTile icon={CalendarCheck} label="Done today" value={`${cls.doneToday}/${cls.started}`} pct={cls.started ? (cls.doneToday / cls.started) * 100 : null} tint="bg-[#EEF0F8] text-[#3c4a9e]" />
            <StatTile icon={Target} label="Attendance" value={cls.avgAttendance != null ? `${cls.avgAttendance}%` : '–'} pct={cls.avgAttendance} tint="bg-[#14153b] text-[#f2b705]" />
            <StatTile icon={UsersThree} label="Regulars" value={cls.regular} pct={cls.started ? (cls.regular / cls.started) * 100 : null} tint="bg-[#E2F4EC] text-[#16825d]" />
            <StatTile icon={Warning} label="Attention" value={cls.needsAttention} tint="bg-[#FDECEE] text-[#b3263a]" />
          </div>
        </div>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Who finished their day, each of the last 14 days */}
        <Panel i={1} className="lg:col-span-2">
          <PanelHead title="Class activity" sub="Students who finished their day, last 14 days" />
          {cls.started === 0 ? (
            <ChartPlaceholder icon={CalendarCheck} title="Nothing to show yet" sub="Activity appears once students reach day 1." />
          ) : (
            <ActivityBars counts={cls.activity} peak={peak} today={today} started={cls.started} />
          )}
        </Panel>

        {/* How the class splits, and who leads */}
        <Panel i={2}>
          <PanelHead title="How the class is doing" sub={scored ? `${scored} ${scored === 1 ? 'student' : 'students'} with a reading` : 'By overall reading'} />
          {scored === 0 ? (
            <div className="flex justify-center py-2">
              <EmptyNote icon={UsersThree} title="No readings yet" sub="Each student gets one from day 1." />
            </div>
          ) : (
            <>
              <div className="flex h-3 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={BANDS.map((b) => `${BAND_LOOK[b].label} ${cls.bands[b]}`).join(', ')}>
                {BANDS.filter((b) => cls.bands[b] > 0).map((b) => (
                  <span key={b} style={{ flex: cls.bands[b], background: BAND_LOOK[b].colour }} />
                ))}
              </div>
              <ul className="mt-3 space-y-1.5">
                {BANDS.map((b) => (
                  <li key={b} className="flex items-center justify-between rounded-xl bg-[#F7F8FC] px-3 py-2">
                    <span className="flex items-center gap-2 text-[13px] font-bold">
                      <span className="size-2.5 rounded-full" style={{ background: BAND_LOOK[b].colour }} aria-hidden />
                      {BAND_LOOK[b].label}
                    </span>
                    <b className="text-[15px] tabular-nums">{cls.bands[b]}</b>
                  </li>
                ))}
              </ul>
              {cls.top.length > 0 && (
                <div className="mt-4">
                  <p className="text-[11px] font-bold tracking-[0.1em] text-[#8a8a9c] uppercase">Top of the class</p>
                  <ol className="mt-1.5 space-y-1">
                    {cls.top.slice(0, 3).map((t, i) => (
                      <li key={t.name + i} className="flex items-center gap-2.5 text-[13.5px]">
                        <span className={cn('flex size-6 items-center justify-center rounded-full text-[11px] font-extrabold', i === 0 ? 'bg-[#f2b705] text-[#14153b]' : 'bg-[#EEF0F8] text-[#3c4a9e]')}>{i + 1}</span>
                        <span className="min-w-0 flex-1 truncate font-bold">{t.name}</span>
                        <b className="tabular-nums">{Math.round(t.score)}</b>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </>
          )}
        </Panel>
      </div>

      <ClassStudentList rows={rows} query={query} />
    </div>
  )
}

/** Students who finished their day, per day; today is the dark bar on the right. */
function ActivityBars({ counts, peak, today, started }: { counts: number[]; peak: number; today: string; started: number }) {
  const H = 160
  return (
    <div role="img" aria-label={`Students who finished their day, last ${counts.length} days: ${counts.join(', ')} of ${started}.`}>
      <div className="relative" style={{ height: H }}>
        <span className="absolute inset-x-0 border-t border-dashed border-[#E6E9F1]" style={{ top: 0 }} aria-hidden>
          <span className="absolute -top-2.5 right-0 bg-white pl-1.5 text-[10.5px] font-semibold text-[#a0a2b4] tabular-nums">{peak}</span>
        </span>
        <span className="absolute inset-x-0 bottom-0 border-t border-[#D9DCE6]" aria-hidden />
        <div className="absolute inset-0 flex items-end gap-1 pr-7 sm:gap-2">
          {counts.map((c, i) => {
            const last = i === counts.length - 1
            const h = Math.max(c ? 4 : 2, (c / peak) * H)
            return (
              <div key={i} className="group relative flex h-full flex-1 items-end justify-center">
                <span className="pg-bar block w-full max-w-9 rounded-t-[5px]" style={{ height: h, background: last ? '#5B6BC0' : c ? 'var(--jk-bar)' : 'var(--jk-track)', '--i': i } as React.CSSProperties} />
                <span
                  className={cn('pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-md bg-[#14153b] px-1.5 py-0.5 text-[11px] font-extrabold whitespace-nowrap text-white tabular-nums transition-opacity', last ? 'opacity-100' : 'opacity-0 group-hover:opacity-100')}
                  style={{ bottom: h + 6 }}
                >
                  {c}
                </span>
              </div>
            )
          })}
        </div>
      </div>
      <div className="mt-2 flex gap-1 pr-7 sm:gap-2" aria-hidden>
        {counts.map((_, i) => {
          const last = i === counts.length - 1
          return (
            <span key={i} className={cn('flex-1 truncate text-center text-[10.5px] font-semibold', last ? 'text-[#14153b]' : 'text-[#a0a2b4]', !last && i % 2 === 1 && 'max-sm:invisible')}>
              {last ? 'Today' : weekdayBefore(today, counts.length - 1 - i)}
            </span>
          )
        })}
      </div>
    </div>
  )
}
