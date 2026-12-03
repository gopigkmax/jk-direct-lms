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
  ink: { tile: 'bg-[#14153b] text-[#f2b705]', text: 'text-[#14153b]', soft: 'bg-[#EEF0F8]', bar: 'bg-[#14153b]', hex: '#14153b' },
  // The app's own blue (Home and Smart Topics): periwinkle on navy and gold.
  indigo: { tile: 'bg-[#5B6BC0] text-white', text: 'text-[#3c4a9e]', soft: 'bg-[#EEF0F8]', bar: 'bg-[#5B6BC0]', hex: '#5B6BC0' },
  gold: { tile: 'bg-[#14153b] text-[#f2b705]', text: 'text-[#b07400]', soft: 'bg-[#FFF2D4]', bar: 'bg-[#f2b705]', hex: '#f2b705' },
  violet: { tile: 'bg-[#6a46c8] text-white', text: 'text-[#6a46c8]', soft: 'bg-[#EEE8FB]', bar: 'bg-[#6a46c8]', hex: '#6a46c8' },
  green: { tile: 'bg-[#16825d] text-white', text: 'text-[#16825d]', soft: 'bg-[#E2F4EC]', bar: 'bg-[#16825d]', hex: '#16825d' },
  coral: { tile: 'bg-[#e0533d] text-white', text: 'text-[#c2412d]', soft: 'bg-[#FDECEA]', bar: 'bg-[#e0533d]', hex: '#e0533d' },
  amber: { tile: 'bg-[#d98a00] text-white', text: 'text-[#a86a00]', soft: 'bg-[#FFF2D4]', bar: 'bg-[#e9a514]', hex: '#d98a00' },
  teal: { tile: 'bg-[#0e8aa3] text-white', text: 'text-[#0a6f84]', soft: 'bg-[#E0F4F7]', bar: 'bg-[#0e8aa3]', hex: '#0e8aa3' },
  blue: { tile: 'bg-[#2757b8] text-white', text: 'text-[#2757b8]', soft: 'bg-[#E8EEFB]', bar: 'bg-[#2757b8]', hex: '#2757b8' },
  slate: { tile: 'bg-[#3b4057] text-white', text: 'text-[#3b4057]', soft: 'bg-[#EEF0F5]', bar: 'bg-[#3b4057]', hex: '#3b4057' },
}

/** The standard card. */
export const card = 'rounded-2xl bg-white shadow-[0_0_0_1px_#e6e8f0,0_10px_28px_-20px_rgba(20,21,59,0.35)]'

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
    <div className="mb-5 sm:mb-6">
      {back && (
        <Link href={back.href} className="mb-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-semibold text-[#5f6178] shadow-[0_0_0_1px_#e6e8f0] transition hover:text-[#14153b]">
          <ArrowLeft className="size-4" aria-hidden /> {back.label}
        </Link>
      )}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-2xl shadow-[0_8px_18px_-10px_rgba(20,21,59,.6)] sm:size-14', t.tile)}>
            <Icon className="size-6 sm:size-7" weight="fill" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className={cn('text-[11px] font-bold tracking-[0.16em] uppercase', t.text)}>{eyebrow ?? mod.label}</p>
            <h1 className="mt-0.5 truncate text-[26px] leading-tight font-black tracking-[-0.03em] sm:text-[32px]">{title}</h1>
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
      <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
      {right && <div className="flex items-center gap-2 text-xs font-semibold text-[#5f6178]">{right}</div>}
    </div>
  )
}

/** Main column + side panel; the panel stacks under the main column on a phone. */
export function Board({ children, side }: { children: React.ReactNode; side?: React.ReactNode }) {
  if (!side) return <div className="space-y-5">{children}</div>
  return (
    <div className="flex flex-wrap items-start gap-5">
      <div className="min-w-0 flex-[999_1_560px] space-y-5">{children}</div>
      <aside className={cn(card, 'min-w-0 flex-[1_1_280px] space-y-5 p-4 sm:p-5 lg:max-w-[340px]')}>{side}</aside>
    </div>
  )
}

/** A small figure: number over label, on the module's soft colour. */
export function Figure({ value, label, tone = 'ink' }: { value: React.ReactNode; label: string; tone?: ModuleTone | 'rose' }) {
  const cls = tone === 'rose' ? 'bg-[#FDECEE] text-[#b3263a]' : cn(TONE[tone].soft, 'text-[#14153b]')
  return (
    <span className={cn('rounded-xl px-2 py-2.5 text-center', cls)}>
      <b className="block text-xl leading-tight font-extrabold tabular-nums">{value}</b>
      <span className="text-[11.5px] font-bold opacity-80">{label}</span>
    </span>
  )
}

/** A date card for headers: a small calendar tile and the weekday. */
export function DateCard({ date, sub, tone = 'ink' }: { date: Date; sub?: React.ReactNode; tone?: ModuleTone }) {
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'Asia/Kolkata' }).format(date)
  return (
    <div className={cn(card, 'flex items-center gap-3 py-2 pr-4 pl-2')}>
      <span className="flex w-12 flex-col items-center overflow-hidden rounded-xl shadow-[0_0_0_1px_#e6e8f0]">
        <span className={cn('w-full py-0.5 text-center text-[10px] font-extrabold tracking-[0.12em] uppercase', TONE[tone].tile)}>{f({ month: 'short' })}</span>
        <span className="py-1 text-xl leading-none font-black tabular-nums">{f({ day: 'numeric' })}</span>
      </span>
      <span>
        <span className="block text-sm font-extrabold">{f({ weekday: 'long' })}</span>
        {sub && <span className="block text-xs font-semibold text-[#5f6178]">{sub}</span>}
      </span>
    </div>
  )
}
