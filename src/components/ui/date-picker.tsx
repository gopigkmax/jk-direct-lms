'use client'

import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Select } from '@/components/ui/select'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`
function parse(v: string): { y: number; m: number; d: number } | null {
  const hit = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  return hit ? { y: Number(hit[1]), m: Number(hit[2]) - 1, d: Number(hit[3]) } : null
}
function nice(v: string): string {
  const p = parse(v)
  return p ? `${p.d} ${MONTHS[p.m].slice(0, 3)} ${p.y}` : ''
}

/** A calendar pop-up for picking a date. Value is `YYYY-MM-DD` ('' = none), so it drops in where a text date was. */
export function DatePicker({
  value,
  onChange,
  placeholder = 'Pick a date',
  ariaLabel,
  min,
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  ariaLabel: string
  /** Earliest pickable day, `YYYY-MM-DD`. */
  min?: string
  className?: string
}) {
  const now = new Date()
  const picked = parse(value)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState({ y: picked?.y ?? now.getFullYear(), m: picked?.m ?? now.getMonth() })
  const root = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    popup.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const lead = (new Date(view.y, view.m, 1).getDay() + 6) % 7 // Monday first
  const days = new Date(view.y, view.m + 1, 0).getDate()
  const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  const today = iso(now.getFullYear(), now.getMonth(), now.getDate())
  const shift = (by: number) => setView((v) => ({ y: v.y + Math.floor((v.m + by) / 12), m: (((v.m + by) % 12) + 12) % 12 }))

  return (
    <div ref={root} className={cn('relative', className)}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-full items-center gap-2 rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface px-3 text-left text-sm outline-none focus-visible:border-[#14153b] focus-visible:ring-2 focus-visible:ring-[#2757b8]/30"
      >
        <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className={cn('min-w-0 flex-1 truncate', !value && 'text-muted-foreground')}>{value ? nice(value) : placeholder}</span>
      </button>
      {open && (
        <div ref={popup} role="dialog" aria-label="Calendar" className="scroll-mb-28 absolute top-full left-0 z-30 mt-1.5 w-[17.5rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-surface p-3 shadow-[0_18px_40px_-16px_rgba(20,21,59,0.35)]">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="flex size-9 items-center justify-center rounded-full hover:bg-[#eef2fb]">
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <p className="text-sm font-bold">
              {MONTHS[view.m]} {view.y}
            </p>
            <button type="button" onClick={() => shift(1)} aria-label="Next month" className="flex size-9 items-center justify-center rounded-full hover:bg-[#eef2fb]">
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-[11px] font-bold text-muted-foreground">
            {WEEK.map((w) => (
              <span key={w} className="py-1">
                {w}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-0.5">
            {cells.map((d, i) => {
              if (d === null) return <span key={`b${i}`} />
              const v = iso(view.y, view.m, d)
              const off = !!min && v < min
              return (
                <button
                  key={v}
                  type="button"
                  disabled={off}
                  onClick={() => {
                    onChange(v)
                    setOpen(false)
                  }}
                  className={cn(
                    'mx-auto flex size-8 items-center sm:size-9 justify-center rounded-full text-sm',
                    v === value ? 'bg-[#14153b] font-bold text-white' : v === today ? 'font-bold text-[#2757b8] ring-1 ring-[#2757b8]/40' : 'hover:bg-[#eef2fb]',
                    off && 'opacity-30',
                  )}
                >
                  {d}
                </button>
              )
            })}
          </div>
          <div className="mt-2 flex justify-between border-t border-border pt-2 text-xs font-bold">
            <button type="button" onClick={() => (onChange(today), setOpen(false))} className="rounded-full px-3 py-1.5 text-[#2757b8] hover:bg-[#eef2fb]">
              Today
            </button>
            {value && (
              <button type="button" onClick={() => (onChange(''), setOpen(false))} className="rounded-full px-3 py-1.5 text-muted-foreground hover:bg-[#eef2fb]">
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** Pick a month and a year (value `YYYY-MM`, '' = none): the app's own look instead of the browser's month box. */
export function MonthPicker({ value, onChange, ariaLabel, className }: { value: string; onChange: (value: string) => void; ariaLabel: string; className?: string }) {
  const thisYear = new Date().getFullYear()
  const [y, m] = value ? value.split('-') : [String(thisYear), '']
  const years = Array.from({ length: 5 }, (_, i) => String(thisYear - 1 + i))
  if (y && !years.includes(y)) years.push(y)
  years.sort()
  const emit = (year: string, month: string) => month && onChange(`${year}-${month}`)
  return (
    <div className={cn('grid grid-cols-[minmax(0,1fr)_6rem] gap-2', className)}>
      <Select ariaLabel={`${ariaLabel} month`} placeholder="Month" value={m} onChange={(mm) => emit(y, mm)} options={MONTHS.map((n, i) => ({ value: pad(i + 1), label: n }))} />
      <Select ariaLabel={`${ariaLabel} year`} value={y} onChange={(yy) => (m ? emit(yy, m) : onChange(''))} options={years.map((v) => ({ value: v, label: v }))} />
    </div>
  )
}
