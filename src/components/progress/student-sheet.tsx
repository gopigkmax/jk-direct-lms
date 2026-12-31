'use client'

import { useState } from 'react'
import Link from 'next/link'
import { CaretDown, CaretUp, MagnifyingGlass } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { onColour } from '@/lib/readable'
import { card, tint } from '@/components/porcelain/ui'
import type { PerformanceBand } from '@/modules/mentorship/domain/analysis'
import { BAND_LOOK } from './band-look'
import type { SheetColumn, SheetRow } from './sheet-rows'

const BANDS: PerformanceBand[] = ['excellent', 'on-track', 'needs-attention', 'falling-behind']
const RANGE: Record<PerformanceBand, string> = { excellent: '85+', 'on-track': '70–84', 'needs-attention': '50–69', 'falling-behind': 'below 50' }
const MARK = { done: 'bg-[#1e3a8a]', missed: 'bg-[#dc2f2f]', today: 'ring-[1.5px] ring-[#f2b705] ring-inset' } as const

const colourOf = (band: PerformanceBand | null) => (band ? BAND_LOOK[band].colour : '#888e9b')

/**
 * The class as a sheet: a row a student, a column a figure. The four colour boxes filter it, the
 * headings sort it, and a name opens that student.
 */
export function StudentSheet({ columns, rows }: { columns: SheetColumn[]; rows: SheetRow[] }) {
  const [band, setBand] = useState<PerformanceBand | null>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ key: string; down: boolean }>({ key: 'score', down: true })

  const needle = query.trim().toLowerCase()
  const value = (r: SheetRow) => r.cells[sort.key]?.sort ?? -1
  const shown = rows
    .filter((r) => (!band || r.band === band) && (!needle || r.name.toLowerCase().includes(needle)))
    .sort((a, b) => {
      const by = sort.key === 'name' ? a.name.localeCompare(b.name) : value(a) - value(b) || b.name.localeCompare(a.name)
      return sort.down ? -by : by
    })

  const head = (key: string, label: string, className?: string) => (
    <th key={key} scope="col" aria-sort={sort.key === key ? (sort.down ? 'descending' : 'ascending') : undefined} className={cn('px-0.5 py-0 text-center font-bold whitespace-nowrap', className)}>
      <button type="button" onClick={() => setSort({ key, down: sort.key === key ? !sort.down : key !== 'name' })} className="inline-flex h-10 items-center gap-1">
        {label}
        {sort.key === key && (sort.down ? <CaretDown className="size-3" weight="bold" aria-hidden /> : <CaretUp className="size-3" weight="bold" aria-hidden />)}
      </button>
    </th>
  )

  return (
    <div className="space-y-2.5">
      {/* Who is doing well: green, yellow, orange, red */}
      <div role="group" aria-label="Show" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {BANDS.map((b) => {
          const on = band === b
          const n = rows.filter((r) => r.band === b).length
          const { label, colour } = BAND_LOOK[b]
          return (
            <button key={b} type="button" aria-pressed={on} onClick={() => setBand(on ? null : b)} className={cn('flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left transition', band && !on && 'opacity-45')} style={{ background: colour, color: onColour(colour) }}>
              <span className="min-w-0">
                <span className="block truncate text-[13px] leading-tight font-extrabold">{label}</span>
                <span className="block text-[11px] font-semibold opacity-85">{RANGE[b]}</span>
              </span>
              <b className="text-2xl leading-none font-extrabold tabular-nums">{n}</b>
            </button>
          )
        })}
      </div>

      <section className={cn(card, 'overflow-hidden')}>
        <div className="flex items-center justify-between gap-3 px-3 py-2.5">
          <p className="text-sm font-extrabold tabular-nums">
            {shown.length} of {rows.length} students
          </p>
          <label className="relative block w-44 sm:w-60">
            <span className="sr-only">Search students</span>
            <MagnifyingGlass className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-2" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name" className="h-9 w-full rounded-xl border border-border bg-surface pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--pc-em)]/40" />
          </label>
        </div>

        <div className="max-h-[70dvh] overflow-auto">
          <table className="w-full border-collapse text-[13px] tabular-nums">
            <thead className="sticky top-0 z-20 bg-[var(--jk-card)] text-[11.5px] text-fg-2">
              <tr className="border-y border-border">
                {head('name', 'Student', 'sticky left-0 z-10 bg-[var(--jk-card)] !text-left pl-3')}
                {columns.map((c) => head(c.key, c.label))}
                <th scope="col" className="px-2 text-left font-bold whitespace-nowrap">
                  14 days
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const who = (
                  <>
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: colourOf(r.band) }} aria-hidden />
                    <span className="max-w-28 truncate font-bold sm:max-w-48">{r.name}</span>
                  </>
                )
                return (
                  <tr key={r.id} className="border-b border-border last:border-b-0 hover:bg-canvas">
                    <th scope="row" className="sticky left-0 z-10 bg-[var(--jk-card)] pl-3 text-left">
                      <Link href={r.href} className="flex h-11 items-center gap-2 pr-2 hover:underline">
                        {who}
                      </Link>
                    </th>
                    {columns.map((c) => {
                      const cell = r.cells[c.key]
                      return (
                        <td key={c.key} className="px-0.5 text-center whitespace-nowrap">
                          <span className="inline-block min-w-9 rounded-lg px-1 py-1 font-bold" style={cell?.tone ? { background: tint(cell.tone, 14), color: cell.tone } : undefined}>
                            {cell?.text ?? '–'}
                          </span>
                        </td>
                      )
                    })}
                    <td className="px-2">
                      <span className="flex gap-[2px]" aria-label={`${r.recent.filter((m) => m === 'done').length} of the last ${r.recent.length} days done`}>
                        {Array.from({ length: 14 }, (_, i) => {
                          const m = r.recent[i - (14 - r.recent.length)]
                          return <span key={i} className={cn('h-4 w-[5px] shrink-0 rounded-full', m ? MARK[m] : 'bg-[var(--jk-track)]')} />
                        })}
                      </span>
                    </td>
                  </tr>
                )
              })}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={columns.length + 2} className="py-8 text-center font-semibold text-fg-2">
                    Nobody matches
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
