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
          <p className="mb-1 text-[11px] font-bold text-[#83938d]">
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
                    s === 'ready' && 'bg-[#0e9f6e] text-white hover:bg-[#0c8a5f]',
                    s === 'draft' && 'bg-[#ff8a3d]/25 text-[#13231e] hover:bg-[#ff8a3d]/35',
                    s === 'notes' && 'bg-[#d3ede2] text-[#0b7a55] hover:bg-[#bfe3d3]',
                    s === 'empty' && 'bg-surface text-[#83938d] shadow-soft hover:ring-[#0e9f6e]/60',
                    on && 'z-10 scale-105 ring-[3px] ring-[#ff8a3d] ring-offset-2 ring-offset-white',
                  )}
                >
                  {n}
                  {s === 'notes' && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-[#ff8a3d]" aria-hidden />}
                  {exam && <span className={cn('absolute inset-x-2 bottom-1 h-[3px] rounded-full', exam.kind === 'window' ? 'bg-[#13231e]/30' : 'bg-[#ff8a3d]')} aria-hidden />}
                </Link>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
