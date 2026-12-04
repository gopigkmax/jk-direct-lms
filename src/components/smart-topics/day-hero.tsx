import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'

const INK_BG =
  'bg-[#14153b] bg-[radial-gradient(110%_90%_at_0%_0%,rgba(242,183,5,0.16),transparent_55%),radial-gradient(80%_120%_at_100%_100%,rgba(39,87,184,0.45),transparent_60%)]'

/** The top of a day: back link, the day number as a gold tile, the topic, and a status chip. */
export function DayHero({
  dayNumber,
  title,
  sub,
  back,
  chip,
  action,
}: {
  dayNumber: number
  title: string
  sub?: string
  back: { href: string; label: string }
  chip?: { label: string; tone: 'gold' | 'blue' | 'rose' | 'plain' } | null
  action?: React.ReactNode
}) {
  return (
    <header className={cn('relative mb-4 overflow-hidden rounded-3xl px-4 pt-4 pb-5 text-white shadow-[0_18px_40px_-24px_rgba(20,21,59,0.8)] sm:mb-5 sm:px-6 sm:pt-5', INK_BG)}>
      <div className="flex items-center justify-between gap-3">
        <Link href={back.href} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[13px] font-semibold text-white/85 ring-1 ring-white/15 hover:bg-white/15 hover:text-white">
          <ArrowLeft className="size-3.5" aria-hidden /> {back.label}
        </Link>
        {action}
      </div>
      <div className="mt-4 flex items-center gap-3.5">
        <span className="flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-linear-to-br from-[#ffd75a] via-[#f2b705] to-[#d99a00] text-[#14153b] shadow-[0_8px_20px_-8px_rgba(242,183,5,0.6)]">
          <span className="text-[9px] leading-none font-black tracking-[0.14em] uppercase">Day</span>
          <span className="st-num text-2xl leading-none font-black">{dayNumber}</span>
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {sub && <p className="text-[11px] font-bold tracking-[0.16em] text-[#f2b705] uppercase">{sub}</p>}
            {chip && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[10.5px] font-black',
                  chip.tone === 'gold' && 'bg-[#f2b705] text-[#14153b]',
                  chip.tone === 'blue' && 'bg-[#5B6BC0] text-white',
                  chip.tone === 'rose' && 'bg-[#E88A9A] text-white',
                  chip.tone === 'plain' && 'bg-white/10 text-white/80',
                )}
              >
                {chip.label}
              </span>
            )}
          </div>
          <h1 className="mt-0.5 text-[22px] leading-tight font-black tracking-[-0.02em] [overflow-wrap:anywhere] sm:text-[28px]">{title}</h1>
        </div>
      </div>
    </header>
  )
}
