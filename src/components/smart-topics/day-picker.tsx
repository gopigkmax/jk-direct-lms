import Link from 'next/link'
import { cn } from '@/lib/utils'
import { PROGRAMME_DAYS, slotForDay } from '@/modules/mentorship/domain/schedule'

export type DayReadiness = 'ready' | 'draft' | 'notes' | 'empty'

/** One tile per day, ten to a row block: blue when saved, gold when the AI's draft waits to be saved, soft when notes wait to be read, white when empty. */
export function DayPicker({ base, selected, status }: { base: string; selected: number; status: Record<number, DayReadiness> }) {
  const blocks = Array.from({ length: PROGRAMME_DAYS / 10 }, (_, b) => Array.from({ length: 10 }, (_, i) => b * 10 + i + 1))
  return (
    <div className="space-y-2.5">
      {blocks.map((days, b) => (
        <div key={b}>
          <p className="mb-1 text-[11px] font-bold text-[#898f9c]">
            Days {days[0]}–{days[9]}
          </p>
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10 lg:grid-cols-5 xl:grid-cols-10">
            {days.map((n) => {
              const s = status[n] ?? 'empty'
              const exam = slotForDay(n)
              const on = n === selected
              return (
                <Link
                  key={n}
                  href={`${base}&day=${n}`}
                  scroll={false}
                  aria-current={on ? 'true' : undefined}
                  title={`Day ${n}${s === 'ready' ? ' · saved' : s === 'draft' ? ' · read, not saved yet' : s === 'notes' ? ' · notes not read yet' : ' · no notes'}${exam ? ` · ${exam.title}` : ''}`}
                  className={cn(
                    'st-num relative flex h-10 items-center justify-center rounded-xl text-[13px] font-semibold transition',
                    s === 'ready' && 'bg-[#1e3a8a] text-white hover:bg-[#2747a0]',
                    s === 'draft' && 'bg-[#f2b705]/25 text-[#1a1f2b] hover:bg-[#f2b705]/35',
                    s === 'notes' && 'bg-[#dce6fb] text-[#1b3380] hover:bg-[#c5d0ee]',
                    s === 'empty' && 'bg-surface text-[#898f9c] shadow-soft hover:ring-[#1e3a8a]/60',
                    on && 'z-10 scale-105 ring-[3px] ring-[#f2b705] ring-offset-2 ring-offset-white',
                  )}
                >
                  {n}
                  {s === 'notes' && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-[#f2b705]" aria-hidden />}
                  {exam && <span className={cn('absolute inset-x-2 bottom-1 h-[3px] rounded-full', exam.kind === 'window' ? 'bg-[#1a1f2b]/30' : 'bg-[#f2b705]')} aria-hidden />}
                </Link>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
