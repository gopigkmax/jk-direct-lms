import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import { moduleFor, type ModuleTone } from './modules'

/*
 * THE MODULE STANDARD — the building blocks every module page uses, taken from Home and Smart Topics:
 * a header with the module's coloured tile, eyebrow and heavy title; white cards on a hairline ring;
 * a main column with an optional side panel. Each module has its own colour (MODULES[].tone) so the
 * tabs share one system but each still looks like itself.
 */

export const TONE: Record<ModuleTone, { tile: string; text: string; soft: string; bar: string; hex: string }> = {
  ink: { tile: 'bg-butter text-fg', text: 'text-fg', soft: 'bg-peri', bar: 'bg-night', hex: '#1a1f2b' },
  // The app's own blue (Home and Smart Topics).
  indigo: { tile: 'bg-peri text-fg', text: 'text-[#1b3380]', soft: 'bg-peri', bar: 'bg-[#1e3a8a]', hex: '#1e3a8a' },
  gold: { tile: 'bg-butter text-fg', text: 'text-[#7a5d00]', soft: 'bg-butter', bar: 'bg-[#f2b705]', hex: '#f2b705' },
  violet: { tile: 'bg-lilac text-fg', text: 'text-[#1a6fae]', soft: 'bg-lilac', bar: 'bg-[#0f766e]', hex: '#0f766e' },
  green: { tile: 'bg-sage text-fg', text: 'text-[#1b3380]', soft: 'bg-sage', bar: 'bg-[#1b3380]', hex: '#1b3380' },
  coral: { tile: 'bg-blush text-fg', text: 'text-[#d23c66]', soft: 'bg-blush', bar: 'bg-[#f0507b]', hex: '#f0507b' },
  amber: { tile: 'bg-butter text-fg', text: 'text-[#7a5d00]', soft: 'bg-butter', bar: 'bg-[#f2b705]', hex: '#c99700' },
  teal: { tile: 'bg-sage text-fg', text: 'text-[#0a6f84]', soft: 'bg-sage', bar: 'bg-[#0e8aa3]', hex: '#0e8aa3' },
  blue: { tile: 'bg-peri text-fg', text: 'text-[#1b3380]', soft: 'bg-peri', bar: 'bg-[#1b3380]', hex: '#1b3380' },
  slate: { tile: 'bg-peri text-fg', text: 'text-[#39404d]', soft: 'bg-peri', bar: 'bg-[#39404d]', hex: '#39404d' },
}

/** The standard card. */
export const card = 'rounded-[1.75rem] bg-surface shadow-soft'

/**
 * The page heading: the module's icon on its coloured tile, a small eyebrow and a heavy title; on the
 * right, whatever the page needs (a date card, a picker, an action). `href` picks the module (its
 * icon, colour and eyebrow); a sub-page passes `back` to show a back link above.
 */
export function ModuleHeader({
  href,
  title,
  eyebrow,
  right,
  back,
}: {
  href: string
  title: React.ReactNode
  /** Defaults to the module's name. */
  eyebrow?: string
  right?: React.ReactNode
  back?: { href: string; label: string }
}) {
  const mod = moduleFor(href)
  const t = TONE[mod.tone]
  const Icon = mod.icon
  return (
    <div className="mb-5 max-sm:mb-3 sm:mb-6">
      {back && (
        <Link href={back.href} className="mb-3 inline-flex h-10 items-center gap-1.5 rounded-full bg-surface px-4 text-sm font-semibold text-fg-2 shadow-soft transition hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden /> {back.label}
        </Link>
      )}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-full max-sm:size-10 sm:size-12', t.tile)}>
            <Icon className="size-6 sm:size-7" weight="fill" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-fg-2">{eyebrow ?? mod.label}</p>
            <h1 className="truncate text-2xl leading-tight font-semibold max-sm:text-xl tracking-[-0.01em] sm:text-[28px]">{title}</h1>
          </div>
        </div>
        {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
      </header>
    </div>
  )
}

/** A section title inside a page, with something small on the right. */
export function SectionTitle({ title, right, className }: { title: React.ReactNode; right?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('mb-2.5 flex flex-wrap items-center justify-between gap-2', className)}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {right && <div className="flex items-center gap-2 text-xs font-semibold text-[#606774]">{right}</div>}
    </div>
  )
}

/** Main column + side panel; the panel stacks under the main column on a phone. */
export function Board({ children, side }: { children: React.ReactNode; side?: React.ReactNode }) {
  if (!side) return <div className="space-y-5">{children}</div>
  return (
    <div className="flex flex-wrap items-start gap-5">
      <div className="min-w-0 flex-[999_1_560px] space-y-5">{children}</div>
      <aside className={cn(card, 'empty:hidden min-w-0 flex-[1_1_280px] space-y-5 p-5 sm:p-6 lg:max-w-[360px]')}>{side}</aside>
    </div>
  )
}

/** A small figure: number over label, on the module's soft colour. */
export function Figure({ value, label, tone = 'ink' }: { value: React.ReactNode; label: string; tone?: ModuleTone | 'rose' }) {
  const cls = tone === 'rose' ? 'bg-blush text-fg' : cn(TONE[tone].soft, 'text-fg')
  return (
    <span className={cn('rounded-[1.25rem] px-2 py-2.5 text-center', cls)}>
      <b className="block text-2xl leading-tight font-semibold tabular-nums">{value}</b>
      <span className="text-[11.5px] font-bold opacity-80">{label}</span>
    </span>
  )
}

/** A date card for headers: a small calendar tile and the weekday. */
export function DateCard({ date, sub, tone = 'ink' }: { date: Date; sub?: React.ReactNode; tone?: ModuleTone }) {
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'Asia/Kolkata' }).format(date)
  return (
    <div className={cn(card, 'flex items-center gap-3 py-2 pr-4 pl-2 max-sm:rounded-full max-sm:px-3 max-sm:py-1.5')}>
      <span className="flex w-12 flex-col items-center overflow-hidden rounded-xl shadow-soft max-sm:hidden">
        <span className={cn('w-full py-0.5 text-center text-[11px] font-semibold', TONE[tone].tile)}>{f({ month: 'short' })}</span>
        <span className="py-1 text-xl leading-none font-semibold tabular-nums">{f({ day: 'numeric' })}</span>
      </span>
      <span>
        <span className="block text-sm font-semibold max-sm:hidden">{f({ weekday: 'long' })}</span>
        {sub && <span className="block text-xs font-semibold text-[#606774]">{sub}</span>}
      </span>
    </div>
  )
}
