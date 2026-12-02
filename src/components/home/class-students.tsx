'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import type { PerformanceBand } from '@/modules/mentorship/domain/analysis'
import { MoreLink, SectionHead, card } from './home-blocks'

export interface StudentRow {
  id: string
  name: string
  /** Today's Smart Topic: finished, still to do, or not in a programme. */
  topic: 'done' | 'pending' | 'none'
  attendancePct: number | null
  score: number | null
  band: PerformanceBand | null
  tasksDone: number
  tasksTotal: number
}

const BAND: Record<PerformanceBand, { label: string; chip: string }> = {
  excellent: { label: 'Excellent', chip: 'bg-emerald-100 text-emerald-800' },
  'on-track': { label: 'On track', chip: 'bg-[#e8eefb] text-[#1d3f87]' },
  'needs-attention': { label: 'Needs attention', chip: 'bg-[#fff2d4] text-[#7a5a00]' },
  'falling-behind': { label: 'Falling behind', chip: 'bg-red-100 text-red-700' },
}

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'topic-done', label: 'Topic done' },
  { key: 'topic-pending', label: 'Topic pending' },
  { key: 'tasks-pending', label: 'Tasks pending' },
] as const
type Filter = (typeof FILTERS)[number]['key']

const keep: Record<Filter, (r: StudentRow) => boolean> = {
  all: () => true,
  'topic-done': (r) => r.topic === 'done',
  'topic-pending': (r) => r.topic === 'pending',
  'tasks-pending': (r) => r.tasksTotal > 0 && r.tasksDone < r.tasksTotal,
}

function TopicMark({ topic }: { topic: StudentRow['topic'] }) {
  if (topic === 'none') return <span className="text-xs font-semibold text-muted-foreground">—</span>
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap', topic === 'done' ? 'bg-[#e2f4ec] text-[#0f5a40]' : 'bg-[#f3efe4] text-muted-foreground')}>
      {topic === 'done' ? '✓ Done' : 'Not yet'}
    </span>
  )
}

function TaskDots({ done, total }: { done: number; total: number }) {
  return (
    <span className="inline-flex items-center gap-1.5" aria-label={`${done} of ${total} tasks done`}>
      <span className="flex gap-[3px]">
        {Array.from({ length: total }, (_, k) => (
          <i key={k} className={cn('size-2 rounded-full', k < done ? 'bg-[#6a46c8]' : 'bg-[#e3dcc8]')} />
        ))}
      </span>
      <span className={cn('text-xs font-extrabold', done === total && total > 0 ? 'text-[#16825d]' : '')}>
        {done}/{total}
      </span>
    </span>
  )
}

/**
 * Every student at a glance for the director: did they finish today's Smart Topic, how many of this
 * week's tasks they handed in, and how they are doing overall. Filters pick out who is behind.
 */
export function ClassStudents({ rows }: { rows: StudentRow[] }) {
  const [filter, setFilter] = useState<Filter>('all')
  const shown = rows.filter(keep[filter])
  const count = (f: Filter) => rows.filter(keep[f]).length

  return (
    <section>
      <SectionHead title="Students">
        <MoreLink href="/smart-topics">Smart Topics</MoreLink>
      </SectionHead>
      <div className={cn(card, 'overflow-hidden')}>
        <div className="flex gap-1.5 overflow-x-auto border-b border-[#f0eadb] px-3 py-2.5 [scrollbar-width:none] sm:px-4 [&::-webkit-scrollbar]:hidden">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              aria-pressed={filter === f.key}
              className={cn('inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition', filter === f.key ? 'bg-[#14153b] text-white' : 'bg-[#f6f2e7] text-muted-foreground hover:text-foreground')}
            >
              {f.label}
              <span className={cn('rounded-full px-1.5 text-[10px]', filter === f.key ? 'bg-white/15' : 'bg-white')}>{count(f.key)}</span>
            </button>
          ))}
        </div>

        {/* Column heads (wide screens) */}
        <div className="hidden grid-cols-[minmax(0,1fr)_110px_120px_130px] gap-3 bg-[#fdfbf5] px-5 py-2 text-[10.5px] font-bold tracking-wide text-muted-foreground uppercase sm:grid">
          <span>Student</span>
          <span>Today&apos;s topic</span>
          <span>Weekly tasks</span>
          <span>Performance</span>
        </div>

        {shown.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">{rows.length === 0 ? 'No students yet.' : 'Nobody here.'}</p>
        ) : (
          <ul className="max-h-[26rem] divide-y divide-[#f0eadb] overflow-y-auto">
            {shown.map((r) => (
              <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_110px_120px_130px] sm:px-5">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#14153b] text-sm font-extrabold text-[#f2b705]">{r.name[0]?.toUpperCase()}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold">{r.name}</span>
                    <span className="block text-[11px] text-muted-foreground">{r.attendancePct !== null ? `${r.attendancePct}% attendance` : 'Not started'}</span>
                  </span>
                </span>
                <span className="justify-self-end sm:justify-self-start">
                  <TopicMark topic={r.topic} />
                </span>
                <span className="col-start-1 pl-12 sm:col-start-auto sm:pl-0">
                  <TaskDots done={r.tasksDone} total={r.tasksTotal} />
                </span>
                <span className="justify-self-end sm:justify-self-start">
                  {r.band ? (
                    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap', BAND[r.band].chip)}>
                      {r.score !== null && <b>{r.score}</b>} {BAND[r.band].label}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
