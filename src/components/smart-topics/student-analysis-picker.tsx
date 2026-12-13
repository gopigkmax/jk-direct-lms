'use client'

import { useState } from 'react'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { tint } from '@/components/porcelain/ui'
import type { StudentAnalysis } from '@/modules/mentorship/application/use-cases'
import { roster, type RosterFilter } from '@/modules/mentorship/domain/class-summary'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'
import { BAND, MyAnalysis } from './my-analysis'

const FILTERS: { key: RosterFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'attention', label: 'Attention' },
  { key: 'regular', label: 'Regular' },
]
/** A search box only earns its place once the list no longer fits at a glance. */
const SEARCH_FROM = 7

const initialOf = (name: string) => (name.trim()[0] ?? '?').toUpperCase()
const colourOf = (s: StudentAnalysis) => (s.analysis.band ? BAND[s.analysis.band].colour : '#82928c')
const standing = (s: StudentAnalysis) => (s.analysis.elapsed === 0 ? 'Not started' : `Day ${s.analysis.elapsed} · ${s.analysis.missed} missed`)

function Avatar({ student, className }: { student: StudentAnalysis; className?: string }) {
  return (
    <span aria-hidden className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-white', className)} style={{ background: colourOf(student) }}>
      {initialOf(student.name)}
    </span>
  )
}

/**
 * The director's "Analysis": every student in a list, lowest score first, and the chosen one's
 * analysis beside it — exactly what that student sees. Switching happens in place.
 */
export function StudentAnalysisPicker({ students }: { students: StudentAnalysis[] }) {
  const [id, setId] = useState<string | null>(null)
  const [filter, setFilter] = useState<RosterFilter>('all')
  const [query, setQuery] = useState('')
  const shown = roster(students, filter, query)
  const current = shown.find((s) => s.enrolmentId === id) ?? shown[0]

  if (students.length === 0) {
    return (
      <section id="analysis" className="scroll-mt-28 p-4">
        <p className="text-sm text-muted-foreground">No students on this programme yet. Once you add students, pick one here to see their analysis.</p>
      </section>
    )
  }

  return (
    <div className="grid gap-3 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="min-w-0 space-y-2">
        <div role="group" aria-label="Show" className="flex gap-1 rounded-full bg-canvas p-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn('min-h-9 flex-1 rounded-full px-2 text-xs font-bold whitespace-nowrap transition-colors', filter === f.key ? 'bg-surface text-fg shadow-soft' : 'text-fg-2 hover:text-fg')}
            >
              {f.label} <span className="tabular-nums opacity-70">{roster(students, f.key).length}</span>
            </button>
          ))}
        </div>

        {students.length >= SEARCH_FROM && (
          <label className="relative block">
            <span className="sr-only">Search students</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-2" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name"
              className="h-10 w-full rounded-full border border-border bg-surface pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--pc-em)]/40"
            />
          </label>
        )}

        {/* A strip to swipe on a phone; a column beside the analysis on a laptop. */}
        <ul className="flex gap-2 overflow-x-auto p-0.5 lg:max-h-[34rem] lg:flex-col lg:gap-1 lg:overflow-x-hidden lg:overflow-y-auto">
          {shown.map((s) => {
            const on = s.enrolmentId === current?.enrolmentId
            return (
              <li key={s.enrolmentId} className="w-48 shrink-0 lg:w-auto">
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setId(s.enrolmentId)}
                  className={cn('flex w-full items-center gap-2.5 rounded-2xl border px-2.5 py-2 text-left transition-colors', on ? 'border-[var(--pc-em)]' : 'border-border hover:bg-canvas lg:border-transparent')}
                  style={on ? { background: tint('var(--pc-em)', 10) } : undefined}
                >
                  <Avatar student={s} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-bold">{s.name}</span>
                    <span className="block truncate text-[11.5px] font-medium text-fg-2">{standing(s)}</span>
                  </span>
                  <span className="shrink-0 text-base font-extrabold tabular-nums" style={{ color: colourOf(s) }}>
                    {s.analysis.score ?? '–'}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      {current ? (
        <MyAnalysis
          title={`Analysis of ${current.name}`}
          analysis={current.analysis}
          header={
            <div className="flex items-center gap-3 px-1">
              <Avatar student={current} className="size-11 text-base" />
              <div className="min-w-0">
                <p className="truncate text-lg leading-tight font-extrabold">{current.name}</p>
                <p className="text-xs font-semibold text-fg-2 tabular-nums">{current.analysis.elapsed === 0 ? 'Not started' : `Day ${current.analysis.elapsed} of ${PROGRAMME_DAYS}`}</p>
              </div>
            </div>
          }
        />
      ) : (
        <p className="flex items-center justify-center py-10 text-sm font-medium text-fg-2">No students match.</p>
      )}
    </div>
  )
}
