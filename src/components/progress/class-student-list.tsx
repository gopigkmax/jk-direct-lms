'use client'

import { useState } from 'react'
import Link from 'next/link'
import { CaretRight, MagnifyingGlass } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { card } from '@/components/app-shell/module-ui'
import { BAND_LOOK } from './band-look'
import type { ConsistencyMark, PerformanceBand } from '@/modules/mentorship/domain/analysis'

export interface StudentListRow {
  id: string
  name: string
  begun: boolean
  score: number | null
  band: PerformanceBand | null
  attendancePct: number | null
  recent: ConsistencyMark[]
  tasksDone: number
  tasksTotal: number
}

type Filter = 'all' | 'attention' | 'not-today' | 'not-started'
const FILTERS: { key: Filter; label: string; keep: (r: StudentListRow) => boolean }[] = [
  { key: 'all', label: 'Everyone', keep: () => true },
  { key: 'attention', label: 'Needs attention', keep: (r) => r.band === 'needs-attention' || r.band === 'falling-behind' },
  { key: 'not-today', label: 'Not done today', keep: (r) => r.begun && r.recent.at(-1) !== 'done' },
  { key: 'not-started', label: 'Not started', keep: (r) => !r.begun },
]

const MARK_CLS: Record<ConsistencyMark, string> = { done: 'bg-[#5B6BC0]', missed: 'bg-[#E88A9A]', today: 'bg-white ring-[1.5px] ring-[#f2b705] ring-inset' }

/**
 * Every student in the class, searchable and filtered by who needs a nudge. Each row opens that
 * student's own progress (`href(id)`).
 */
export function ClassStudentList({ rows, query }: { rows: StudentListRow[]; /** Extra query string kept on each link, e.g. `&p=…`. */ query?: string }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const keep = FILTERS.find((f) => f.key === filter)!.keep
  const shown = rows.filter((r) => keep(r) && (!needle || r.name.toLowerCase().includes(needle)))

  return (
    <section className={cn(card, 'pg-in overflow-hidden')} style={{ '--i': 4 } as React.CSSProperties}>
      <div className="flex flex-col gap-3 border-b border-[#EEF0F5] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h2 className="text-[17px] font-extrabold tracking-[-0.01em]">Students</h2>
          <p className="mt-0.5 text-[12.5px] text-[#6b6d82]">Tap a student to see their progress</p>
        </div>
        <label className="relative block sm:w-64">
          <span className="sr-only">Search students</span>
          <MagnifyingGlass className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#8a8a9c]" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name"
            className="h-10 w-full rounded-xl bg-[#F4F5FA] pr-3 pl-9 text-sm font-medium ring-1 ring-[#E6E8F0] outline-none placeholder:text-[#a0a2b4] focus:bg-white focus:ring-2 focus:ring-[#5B6BC0]"
          />
        </label>
      </div>

      <div className="flex gap-1.5 overflow-x-auto px-4 pt-3 pb-1 [scrollbar-width:none] sm:px-5 [&::-webkit-scrollbar]:hidden">
        {FILTERS.map((f) => {
          const on = filter === f.key
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              aria-pressed={on}
              className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold transition', on ? 'bg-[#14153b] text-white' : 'bg-[#F4F5FA] text-[#5f6178] hover:text-[#14153b]')}
            >
              {f.label}
              <span className={cn('rounded-full px-1.5 text-[11px] tabular-nums', on ? 'bg-white/15' : 'bg-white')}>{rows.filter(f.keep).length}</span>
            </button>
          )
        })}
      </div>

      {/* Column heads (wide screens) */}
      <div className="mt-2 hidden grid-cols-[minmax(0,1fr)_150px_96px_150px_84px_20px] items-center gap-4 bg-[#FBFCFE] px-5 py-2 text-[10.5px] font-bold tracking-[0.08em] text-[#8a8a9c] uppercase md:grid">
        <span>Student</span>
        <span>Score</span>
        <span>Attendance</span>
        <span>Last 14 days</span>
        <span>Tasks</span>
        <span />
      </div>

      {shown.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-[#6b6d82]">{rows.length === 0 ? 'No students yet.' : 'Nobody matches.'}</p>
      ) : (
        <ul className="divide-y divide-[#F0F1F6]">
          {shown.map((r) => {
            const band = r.band ? BAND_LOOK[r.band] : null
            return (
              <li key={r.id}>
                <Link
                  href={`/progress?student=${encodeURIComponent(r.id)}${query ?? ''}`}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3.5 transition-colors hover:bg-[#F7F8FC] sm:px-5 md:grid-cols-[minmax(0,1fr)_150px_96px_150px_84px_20px] md:gap-4"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#EEF0F8] text-[15px] font-extrabold text-[#3c4a9e] ring-2 ring-offset-1 ring-offset-white" style={{ '--tw-ring-color': band?.colour ?? '#E6E8F0' } as React.CSSProperties}>
                      {(r.name.trim()[0] ?? '?').toUpperCase()}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[14.5px] font-bold">{r.name}</span>
                      {band ? (
                        <span className="text-[12px] font-bold" style={{ color: band.colour }}>
                          {band.label}
                        </span>
                      ) : (
                        <span className="text-[12px] font-semibold text-[#8a8a9c]">Not started</span>
                      )}
                    </span>
                  </span>

                  {/* Phones: score on the right of the name; the rest in a line underneath */}
                  <span className="text-right md:hidden">
                    <span className="block text-[18px] leading-none font-black tabular-nums">{r.score ?? '–'}</span>
                    <span className="text-[10.5px] font-bold text-[#8a8a9c] uppercase">score</span>
                  </span>
                  <span className="col-span-2 flex items-center justify-between gap-3 pl-[52px] text-[12px] font-semibold text-[#6b6d82] md:hidden">
                    <MiniStrip marks={r.recent} />
                    <span className="shrink-0 tabular-nums">
                      {r.attendancePct != null ? `${Math.round(r.attendancePct)}% att.` : '–'} · {r.tasksDone}/{r.tasksTotal} tasks
                    </span>
                  </span>

                  {/* Wide screens: one column each */}
                  <span className="hidden items-center gap-2.5 md:flex">
                    <span className="w-8 text-[15px] font-black tabular-nums">{r.score ?? '–'}</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EEF0F5]">
                      <span className="block h-full rounded-full" style={{ width: `${r.score ?? 0}%`, background: band?.colour ?? 'var(--jk-bar-grey)' }} />
                    </span>
                  </span>
                  <span className="hidden text-[14px] font-bold tabular-nums md:block">{r.attendancePct != null ? `${Math.round(r.attendancePct)}%` : '–'}</span>
                  <span className="hidden md:block">
                    <MiniStrip marks={r.recent} />
                  </span>
                  <span className={cn('hidden text-[14px] font-bold tabular-nums md:block', r.tasksTotal > 0 && r.tasksDone >= r.tasksTotal ? 'text-[#16825d]' : 'text-[#14153b]')}>
                    {r.tasksDone}/{r.tasksTotal}
                  </span>
                  <CaretRight className="hidden size-4 text-[#c3c5d3] transition-transform group-hover:translate-x-0.5 group-hover:text-[#5B6BC0] md:block" weight="bold" aria-hidden />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** The last fortnight as tiny capsules. */
function MiniStrip({ marks }: { marks: ConsistencyMark[] }) {
  if (marks.length === 0) return <span className="text-[12px] text-[#a0a2b4]">–</span>
  return (
    <span className="flex gap-[3px]" aria-label={`Last ${marks.length} days: ${marks.filter((m) => m === 'done').length} done, ${marks.filter((m) => m === 'missed').length} missed`}>
      {marks.map((m, i) => (
        <span key={i} className={cn('h-4 w-[7px] rounded-full', MARK_CLS[m])} />
      ))}
    </span>
  )
}
