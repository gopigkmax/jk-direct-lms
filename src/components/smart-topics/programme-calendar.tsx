'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

/** A calendar date's mark: the programme day on it and how it went. */
export interface CalendarMark {
  /** `YYYY-MM-DD` */
  date: string
  dayNumber: number
  tone: 'done' | 'missed' | 'today' | 'ahead' | 'ready' | 'empty'
  exam: boolean
}

const TONE: Record<CalendarMark['tone'], string> = {
  done: 'bg-[#5B6BC0] text-white',
  missed: 'bg-[#E88A9A] text-white',
  today: 'bg-[#f2b705] text-[#14153b]',
  ready: 'bg-[#DDE2F6] text-[#3c4a9e]',
  empty: 'bg-white text-[#8a8a9c] ring-1 ring-[#E6E8F0]',
  ahead: 'text-[#5f6178]',
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const utc = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
const ym = (d: Date) => d.getUTCFullYear() * 12 + d.getUTCMonth()

/**
 * The programme on a month calendar: each date carries its programme day, coloured by how it went.
 * Arrows step through the months the programme spans; it opens on today's month.
 */
export function ProgrammeCalendar({ marks, today, legend }: { marks: CalendarMark[]; today: string; legend: { tone: CalendarMark['tone']; label: string }[] }) {
  const byDate = new Map(marks.map((m) => [m.date, m]))
  const first = marks.length ? ym(utc(marks[0].date)) : ym(utc(today))
  const last = marks.length ? ym(utc(marks[marks.length - 1].date)) : first
  const [month, setMonth] = useState(() => Math.min(last, Math.max(first, ym(utc(today)))))
  const year = Math.floor(month / 12)
  const m = month % 12
  const start = new Date(Date.UTC(year, m, 1))
  const lead = (start.getUTCDay() + 6) % 7 // Monday first
  const daysIn = new Date(Date.UTC(year, m + 1, 0)).getUTCDate()
  const cells = Array.from({ length: Math.ceil((lead + daysIn) / 7) * 7 }, (_, i) => {
    const d = i - lead + 1
    if (d < 1 || d > daysIn) return null
    const iso = `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    return { d, iso, mark: byDate.get(iso) }
  })
  const arrow = 'flex size-8 items-center justify-center rounded-lg bg-[#EEF0F8] text-[#14153b] transition hover:bg-[#DDE2F6] disabled:opacity-35'

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className={arrow} onClick={() => setMonth(month - 1)} disabled={month <= first} aria-label="Previous month">
          <ChevronLeft className="size-4" />
        </button>
        <p className="text-base font-extrabold">
          {MONTHS[m]} {year}
        </p>
        <button type="button" className={arrow} onClick={() => setMonth(month + 1)} disabled={month >= last} aria-label="Next month">
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11.5px] font-bold text-[#8a8a9c]">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i} className="pb-0.5">
            {d}
          </span>
        ))}
        {cells.map((c, i) =>
          !c ? (
            <span key={i} />
          ) : (
            <span
              key={i}
              title={c.mark ? `Day ${c.mark.dayNumber}${c.mark.exam ? ' · exam after this day' : ''}` : undefined}
              className={cn(
                'st-num relative flex h-9 items-center justify-center rounded-full text-[13px] font-bold',
                c.mark ? TONE[c.mark.tone] : 'text-[#C9CDDC]',
                c.mark?.exam && 'rounded-lg outline-[1.5px] outline-offset-1 outline-[#14153b] outline-solid',
              )}
            >
              {c.d}
            </span>
          ),
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[12px] font-semibold text-[#5f6178]">
        {legend.map((l) => (
          <span key={l.label} className="inline-flex items-center gap-1.5">
            <i className={cn('size-2.5 rounded-full', TONE[l.tone])} />
            {l.label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-[3px] outline-[1.5px] outline-[#14153b] outline-solid" />
          Exam
        </span>
      </div>
    </div>
  )
}
