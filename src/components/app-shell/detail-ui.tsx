import Link from 'next/link'
import { ArrowLeft, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { card } from './module-ui'

/*
 * THE DETAIL STANDARD — the building blocks for secondary screens (one task, one exam, one paper, one
 * note, one quiz…), to sit beside module-ui.tsx: a hero banner washed in the colour of the thing,
 * "windows" (cards with a title bar), stat tiles, a ring, a countdown, a date track, a step list,
 * filter tabs, a split bar and small bars. Pages lay them out in module-ui's Board (main + side panel).
 */

/** The back pill above a detail page. */
export function BackPill({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="mb-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-semibold text-[#5f6178] shadow-[0_0_0_1px_#e6e8f0] transition hover:-translate-x-0.5 hover:text-[#14153b]">
      <ArrowLeft className="size-4" aria-hidden /> {label}
    </Link>
  )
}

/**
 * A detail page's hero: a banner washed in `hex`, dotted and ringed, with the thing's art, an eyebrow,
 * a heavy title and a line under it; `right` holds a ring, a countdown or the page's actions; `chips`
 * run along a white strip at the bottom; `children` go under the title inside the banner.
 */
export function DetailHero({
  back,
  hex,
  art,
  eyebrow,
  title,
  sub,
  right,
  chips,
  backdrop,
  children,
}: {
  back?: { href: string; label: string }
  hex: string
  art: React.ReactNode
  eyebrow: React.ReactNode
  title: React.ReactNode
  sub?: React.ReactNode
  right?: React.ReactNode
  chips?: React.ReactNode
  /** Extra decoration drawn behind the banner (an illustration). */
  backdrop?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div className="mb-4">
      {back && <BackPill href={back.href} label={back.label} />}
      <section className={cn(card, 'relative overflow-hidden')}>
        <div className="relative isolate overflow-hidden p-4 sm:p-6" style={{ background: `linear-gradient(120deg, ${hex}29 0%, ${hex}12 48%, var(--jk-card) 100%)` }}>
          <span
            className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(100deg,transparent_30%,black)]"
            style={{ backgroundImage: `radial-gradient(${hex}38 1.2px, transparent 1.3px)`, backgroundSize: '16px 16px' }}
            aria-hidden
          />
          <span className="pointer-events-none absolute -top-20 -right-12 -z-10 size-56 rounded-full border-[22px] opacity-[0.11]" style={{ borderColor: hex }} aria-hidden />
          <span className="pointer-events-none absolute right-40 -bottom-12 -z-10 size-24 rounded-full opacity-[0.08]" style={{ background: hex }} aria-hidden />
          {backdrop}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3.5 sm:gap-4">
              <span className="shrink-0">{art}</span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold tracking-[0.16em] uppercase" style={{ color: hex }}>
                  {eyebrow}
                </p>
                <h1 className="mt-0.5 text-[24px] leading-tight font-black tracking-[-0.03em] break-words sm:text-[30px]">{title}</h1>
                {sub && <div className="mt-0.5 text-sm font-medium text-[#14153b]/70">{sub}</div>}
              </div>
            </div>
            {right && <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">{right}</div>}
          </div>
          {children && <div className="relative mt-4">{children}</div>}
        </div>
        {chips && <div className="flex flex-wrap items-center gap-1.5 border-t border-[#EEF0F5] bg-white px-4 py-2.5 sm:gap-2 sm:px-6 sm:py-3">{chips}</div>}
      </section>
    </div>
  )
}

/** A small fact on the hero's strip: an optional icon and a few words. */
export function HeroChip({ icon: Icon, tone = 'plain', children }: { icon?: React.ComponentType<{ className?: string }>; tone?: 'plain' | 'live' | 'draft' | 'bad'; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold',
        tone === 'plain' && 'bg-[#EEF0F8] text-[#14153b]/80',
        tone === 'live' && 'bg-emerald-100 text-emerald-800',
        tone === 'draft' && 'bg-[#f2b705]/30 text-[#6b4f00]',
        tone === 'bad' && 'bg-red-100 text-red-700',
      )}
    >
      {Icon && <Icon className="size-3.5 opacity-75" aria-hidden />}
      {children}
    </span>
  )
}

/** A "window": a card with a title bar (an icon or accent stripe, the title, something on the right). */
export function Window({
  title,
  icon,
  right,
  hex = '#6a46c8',
  className,
  bodyClassName,
  children,
}: {
  title: React.ReactNode
  icon?: React.ReactNode
  right?: React.ReactNode
  hex?: string
  className?: string
  bodyClassName?: string
  children: React.ReactNode
}) {
  return (
    <section className={cn(card, 'overflow-hidden', className)}>
      <header className="flex items-center gap-3 border-b border-[#EEF0F5] bg-linear-to-b from-[#FAFBFE] to-white px-4 py-3 sm:px-5">
        {icon ?? <span className="h-4 w-1 shrink-0 rounded-full" style={{ background: hex }} aria-hidden />}
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-extrabold">{title}</h2>
        {right !== undefined && right !== null && <div className="shrink-0 text-sm font-semibold text-[#5f6178]">{right}</div>}
      </header>
      <div className={cn('p-4 sm:p-5', bodyClassName)}>{children}</div>
    </section>
  )
}

/** A stat tile: a label, a big number, an optional line and bar under it. */
export function StatTile({
  label,
  value,
  sub,
  hex,
  fraction,
  icon: Icon,
}: {
  label: string
  value: React.ReactNode
  sub?: React.ReactNode
  hex: string
  fraction?: number
  icon?: React.ComponentType<{ className?: string }>
}) {
  return (
    <div className={cn(card, 'relative overflow-hidden p-3 sm:p-4')}>
      <span className="pointer-events-none absolute -top-6 -right-6 size-16 rounded-full opacity-[0.10]" style={{ background: hex }} aria-hidden />
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-[11px] font-bold tracking-wide text-[#5f6178] uppercase">{label}</p>
        {Icon && (
          <span className="relative flex size-7 shrink-0 items-center justify-center rounded-lg" style={{ background: `${hex}1a`, color: hex }}>
            <Icon className="size-4" aria-hidden />
          </span>
        )}
      </div>
      <p className="mt-1 text-2xl leading-tight font-black tabular-nums sm:text-[28px]">{value}</p>
      {sub && <p className="truncate text-xs font-semibold text-[#5f6178]">{sub}</p>}
      {fraction !== undefined && (
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[#EEF0F5]">
          <span className="block h-full rounded-full" style={{ width: `${Math.round(clamp(fraction) * 100)}%`, background: hex }} />
        </span>
      )}
    </div>
  )
}

const clamp = (f: number) => Math.min(1, Math.max(0, f))

/** A progress ring with whatever goes in the middle. */
export function ProgressRing({ fraction, hex, size = 72, stroke = 8, label, children }: { fraction: number; hex: string; size?: number; stroke?: number; label?: string; children: React.ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const f = clamp(fraction)
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role={label ? 'img' : undefined} aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`${hex}22`} strokeWidth={stroke} />
        {f > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={hex} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - f)} />}
      </svg>
      <span className="relative text-center leading-tight">{children}</span>
    </span>
  )
}

/** For the hero's right side: a ring and two lines beside it, on a white glassy card. */
export function RingCard({ fraction, hex, center, title, sub }: { fraction: number; hex: string; center: React.ReactNode; title: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white/85 py-2 pr-4 pl-2 shadow-[0_0_0_1px_#e6e8f0] backdrop-blur">
      <ProgressRing fraction={fraction} hex={hex} size={56} stroke={6}>
        <span className="text-[13px] font-black tabular-nums">{center}</span>
      </ProgressRing>
      <span>
        <span className="block text-sm font-extrabold">{title}</span>
        {sub && <span className="block text-xs font-semibold text-[#5f6178]">{sub}</span>}
      </span>
    </div>
  )
}

/** For the hero's right side: a big day count and what it counts to. */
export function Countdown({ days, label, hex }: { days: number; label: React.ReactNode; hex: string }) {
  const past = days < 0
  const n = Math.abs(days)
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white/85 py-2 pr-4 pl-2 shadow-[0_0_0_1px_#e6e8f0] backdrop-blur">
      <span className="flex size-14 flex-col items-center justify-center rounded-xl text-white shadow-[0_8px_16px_-10px_rgba(20,21,59,.6)]" style={{ background: past ? '#9a9db0' : hex }}>
        {days === 0 ? (
          <b className="text-sm leading-none font-black">TODAY</b>
        ) : (
          <>
            <b className="text-xl leading-none font-black tabular-nums">{n}</b>
            <span className="text-[9px] font-extrabold tracking-wider uppercase">{n === 1 ? 'day' : 'days'}</span>
          </>
        )}
      </span>
      <span>
        <span className="block text-sm font-extrabold">{days === 0 ? 'It is today' : past ? 'Ago' : 'To go'}</span>
        <span className="block text-xs font-semibold text-[#5f6178]">{label}</span>
      </span>
    </div>
  )
}

/** A track from a start day to an end day, with today marked on it. */
export function DateTrack({ start, end, fraction, todayLabel, hex }: { start: { label: string; date: string }; end: { label: string; date: string }; fraction: number; todayLabel: string; hex: string }) {
  const pct = Math.round(clamp(fraction) * 100)
  return (
    <div>
      <div className="relative mx-2 mt-8 h-2 rounded-full bg-[#EEF0F5]">
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: hex }} />
        <span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow" style={{ left: `${pct}%`, background: hex }} />
        <span className="absolute -top-8 -translate-x-1/2 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold whitespace-nowrap text-white" style={{ left: `${Math.min(80, Math.max(20, pct))}%`, background: hex }}>
          {todayLabel}
        </span>
      </div>
      <div className="mt-2.5 flex justify-between text-xs">
        <span>
          <span className="block font-bold text-[#5f6178]">{start.label}</span>
          <span className="font-extrabold">{start.date}</span>
        </span>
        <span className="text-right">
          <span className="block font-bold text-[#5f6178]">{end.label}</span>
          <span className="font-extrabold">{end.date}</span>
        </span>
      </div>
    </div>
  )
}

export type StepState = 'done' | 'now' | 'todo' | 'bad'

/** A vertical list of steps: done ones ticked, the current one ringed, a problem one in red. */
export function Steps({ steps, hex }: { steps: { label: string; sub?: React.ReactNode; state: StepState }[]; hex: string }) {
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex gap-3">
          {i < steps.length - 1 && <span className="absolute top-8 left-[13px] h-[calc(100%-20px)] w-0.5 rounded-full" style={{ background: s.state === 'done' ? hex : 'var(--jk-track)' }} aria-hidden />}
          <span
            className={cn(
              'relative flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-black',
              s.state === 'todo' && 'bg-[#EEF0F5] text-[#9a9db0]',
              s.state === 'bad' && 'bg-red-500 text-white',
              s.state === 'done' && 'text-white',
              s.state === 'now' && 'bg-white',
            )}
            style={s.state === 'done' ? { background: hex } : s.state === 'now' ? { color: hex, boxShadow: `inset 0 0 0 2.5px ${hex}` } : undefined}
          >
            {s.state === 'done' ? <Check className="size-4" strokeWidth={3} aria-hidden /> : s.state === 'bad' ? '!' : i + 1}
          </span>
          <span className="min-w-0 pt-0.5">
            <span className={cn('block text-sm font-bold', s.state === 'todo' && 'text-[#9a9db0]')}>{s.label}</span>
            {s.sub && <span className="block text-xs text-[#5f6178]">{s.sub}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** Filter tabs as links, each with a count; scrolls sideways on a phone. */
export function FilterTabs({ items, hex }: { items: { href: string; label: string; count?: number; active: boolean }[]; hex: string }) {
  return (
    <nav className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" aria-label="Filter">
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          scroll={false}
          aria-current={t.active ? 'true' : undefined}
          className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold transition', t.active ? 'text-white shadow-sm' : 'bg-[#EEF0F8] text-[#5f6178] hover:text-[#14153b]')}
          style={t.active ? { background: hex } : undefined}
        >
          {t.label}
          {t.count !== undefined && <span className={cn('rounded-full px-1.5 text-[11px] tabular-nums', t.active ? 'bg-white/20' : 'bg-white')}>{t.count}</span>}
        </Link>
      ))}
    </nav>
  )
}

/** A stacked bar of parts with a legend under it. */
export function SplitBar({ parts }: { parts: { label: string; value: number; hex: string }[] }) {
  const total = parts.reduce((n, p) => n + p.value, 0)
  return (
    <div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-[#EEF0F5]">
        {total > 0 && parts.map((p) => (p.value > 0 ? <span key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.hex }} title={`${p.label}: ${p.value}`} /> : null))}
      </div>
      <ul className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2 text-xs font-semibold text-[#5f6178]">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: p.hex }} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{p.label}</span>
            <b className="text-[#14153b] tabular-nums">{p.value}</b>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Small bars: one per value, with labels under them. */
export function MiniBars({ values, labels, hex, highlight, height = 64, ariaLabel }: { values: number[]; labels: string[]; hex: string; highlight?: number; height?: number; ariaLabel: string }) {
  const max = Math.max(1, ...values)
  return (
    <div className="flex items-end gap-1.5" style={{ height: height + 18 }} role="img" aria-label={ariaLabel}>
      {values.map((v, i) => (
        <span key={i} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${labels[i]}: ${v}`}>
          <span className="w-full rounded-md" style={{ height: Math.max(4, (v / max) * height), background: highlight === undefined || highlight === i ? hex : `${hex}45` }} />
          <span className="max-w-full truncate text-[10px] font-bold text-[#5f6178] tabular-nums">{labels[i]}</span>
        </span>
      ))}
    </div>
  )
}

/** An empty state: a picture, a line, and an optional smaller one. */
export function EmptyState({ art, title, sub, className }: { art: React.ReactNode; title: React.ReactNode; sub?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center rounded-2xl border-2 border-dashed border-[#e6e8f0] bg-[#FAFBFE] px-6 py-8 text-center', className)}>
      {art}
      <p className="mt-3 text-sm font-bold">{title}</p>
      {sub && <p className="mt-0.5 text-xs text-[#5f6178]">{sub}</p>}
    </div>
  )
}

/** A side-panel block: a small heading and its content. */
export function SideBlock({ title, right, children }: { title: React.ReactNode; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <p className="text-base font-extrabold">{title}</p>
        {right && <span className="text-xs font-semibold text-[#5f6178]">{right}</span>}
      </div>
      {children}
    </div>
  )
}

/** A person's round initial. */
export function Avatar({ name, hex, size = 'md' }: { name: string; hex: string; size?: 'md' | 'lg' }) {
  return (
    <span
      className={cn('flex shrink-0 items-center justify-center rounded-full font-extrabold', size === 'lg' ? 'size-12 text-lg text-white shadow-[0_8px_16px_-10px_rgba(20,21,59,.6)]' : 'size-9 text-sm')}
      style={size === 'lg' ? { background: hex } : { background: `${hex}1f`, color: hex }}
      aria-hidden
    >
      {name.trim()[0]?.toUpperCase() ?? '?'}
    </span>
  )
}

/** A score as a coloured pill: green from 60%, gold from 35%, red below. */
export function ScorePill({ pct, prefix = '' }: { pct: number; prefix?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-extrabold tabular-nums', pct >= 60 ? 'bg-emerald-100 text-emerald-800' : pct >= 35 ? 'bg-[#fff2d4] text-[#7a5a00]' : 'bg-red-100 text-red-700')}>
      {prefix}
      {pct}%
    </span>
  )
}
