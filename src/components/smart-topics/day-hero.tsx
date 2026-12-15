import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Books } from '@/components/app-shell/art'

/**
 * The head of a day: back link, the day number, the topic and a status chip, on the green band. From
 * `lg` it stands as a tall card beside the day's steps.
 */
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
    <header className="relative isolate overflow-hidden rounded-[1.75rem] p-4 text-white max-sm:rounded-[1.25rem] max-sm:p-3 sm:p-6 lg:pb-36" style={{ background: 'linear-gradient(150deg,#0a1a3f,#1e3a8a)' }}>
      <span className="pointer-events-none absolute -top-20 -right-16 -z-10 size-56 rounded-full bg-white/[0.07]" aria-hidden />
      <Books className="pointer-events-none absolute -right-3 -bottom-2 -z-10 w-28 opacity-30 max-sm:hidden sm:w-36 lg:opacity-70" />
      <div className="flex items-center justify-between gap-3">
        <Link href={back.href} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-3.5 text-[13px] font-bold text-white">
          <ArrowLeft className="size-3.5" aria-hidden /> {back.label}
        </Link>
        {action}
      </div>
      <div className="mt-4 flex items-center gap-3.5 max-sm:mt-2 max-sm:gap-2.5 lg:flex-col lg:items-start">
        <span className="flex size-14 shrink-0 flex-col max-sm:size-11 max-sm:rounded-xl items-center justify-center rounded-2xl bg-surface text-fg">
          <span className="text-[11px] leading-none font-bold">Day</span>
          <span className="st-num text-xl leading-none font-extrabold">{dayNumber}</span>
        </span>
        <div className="min-w-0 flex-1 lg:flex-none">
          <div className="flex flex-wrap items-center gap-2">
            {sub && <p className="text-[13px] font-semibold text-[#ceddfc]">{sub}</p>}
            {chip && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[11px] font-bold',
                  chip.tone === 'gold' && 'bg-[#f2b705] text-[color:var(--pc-on-color)]',
                  chip.tone === 'blue' && 'bg-white/20 text-white',
                  chip.tone === 'rose' && 'bg-[#d23c66] text-white',
                  chip.tone === 'plain' && 'bg-surface text-fg',
                )}
              >
                {chip.label}
              </span>
            )}
          </div>
          <h1 className="mt-1 text-[22px] leading-tight max-sm:mt-0.5 max-sm:text-lg max-sm:leading-snug font-extrabold tracking-[-0.02em] [overflow-wrap:anywhere] sm:text-[28px]">{title}</h1>
        </div>
      </div>
    </header>
  )
}
