import Link from 'next/link'
import { ArrowLeft, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { inkOf, onColour } from '@/lib/readable'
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
    <Link href={href} className="mb-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-4 text-sm font-semibold text-fg-2 shadow-soft transition hover:-translate-x-0.5 hover:text-[#1a1f2b]">
      <ArrowLeft className="size-4" aria-hidden /> {label}
    </Link>
  )
}

/**
 * A detail page's hero: a compact green band (the Porcelain banner) with the back link, the thing's art,
 * an eyebrow, a heavy title and a line under it; `right` holds a ring, a countdown or the page's
 * actions; `chips` sit under the title; `children` go below, inside the band.
 */
export function DetailHero({
  back,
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
  /** The thing's colour; the band itself is always green. */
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
    <section className="relative isolate mb-4 overflow-hidden rounded-[1.75rem] p-4 text-white max-sm:mb-2.5 max-sm:rounded-[1.25rem] max-sm:p-3 sm:px-6 sm:py-4" style={{ background: 'linear-gradient(120deg,#0a1a3f,#1e3a8a)' }}>
      <span className="pointer-events-none absolute -top-24 -right-10 -z-10 size-64 rounded-full bg-white/[0.07]" aria-hidden />
      <span className="pointer-events-none absolute right-56 -bottom-16 -z-10 size-32 rounded-full bg-white/[0.06]" aria-hidden />
      {backdrop}
      <div className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 max-sm:mb-1.5">
        {back && (
          <Link href={back.href} className="inline-flex h-8 items-center max-sm:h-9 gap-1.5 rounded-full border border-white/30 bg-white/15 px-3 text-[13px] font-bold text-white transition hover:-translate-x-0.5">
            <ArrowLeft className="size-3.5" aria-hidden /> {back.label}
          </Link>
        )}
        <p className="min-w-0 text-[13px] font-semibold text-[#ceddfc]">{eyebrow}</p>
      </div>
      <div className="flex flex-col gap-3 max-sm:gap-2 sm:flex-row sm:items-center sm:gap-5">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <span className="shrink-0 rounded-2xl bg-surface p-1 shadow-soft max-sm:hidden">{art}</span>
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] leading-tight font-extrabold tracking-[-0.02em] [overflow-wrap:anywhere] max-sm:text-lg max-sm:leading-snug sm:text-[28px]">{title}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 max-sm:gap-y-1">
              {sub && <div className="text-sm font-semibold text-[#e7eefe] max-sm:text-xs">{sub}</div>}
              {chips && <div className="flex flex-wrap items-center gap-1.5 max-sm:w-full max-sm:min-w-0">{chips}</div>}
            </div>
          </div>
        </div>
        {right && <div className="flex shrink-0 flex-wrap items-center gap-2 text-fg sm:justify-end">{right}</div>}
      </div>
      {children && <div className="relative mt-3">{children}</div>}
    </section>
  )
}

/** A small fact on the hero's strip: an optional icon and a few words. */
export function HeroChip({ icon: Icon, tone = 'plain', children }: { icon?: React.ComponentType<{ className?: string }>; tone?: 'plain' | 'live' | 'draft' | 'bad'; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold',
        tone === 'plain' && 'bg-[#e9eefa] text-[#1a1f2b]',
        tone === 'live' && 'bg-emerald-100 text-emerald-800',
        tone === 'draft' && 'bg-[#ffe9a8] text-[#6b4f00]',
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
  hex = '#1e3a8a',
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
      <header className="flex items-center gap-3 px-4 pt-4 pb-0 max-sm:px-3 max-sm:pt-3 sm:px-6 sm:pt-5">
        {icon ?? <span className="h-4 w-1 shrink-0 rounded-full" style={{ background: hex }} aria-hidden />}
        <h2 className="min-w-0 flex-1 truncate text-base font-bold">{title}</h2>
        {right !== undefined && right !== null && <div className="shrink-0 text-sm font-semibold text-[#606774]">{right}</div>}
      </header>
      <div className={cn('p-4 max-sm:p-3 sm:p-5', bodyClassName)}>{children}</div>
    </section>
  )
}

/** A stat tile: an icon, then the number and its label, with an optional line and bar. */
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
    <div className={cn(card, 'flex items-center gap-3 p-3 max-sm:gap-2 max-sm:p-2.5 sm:px-4')}>
      {Icon && (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl max-sm:size-8 max-sm:rounded-lg" style={{ background: `${hex}1f`, color: hex }}>
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-2xl leading-tight font-extrabold tabular-nums max-sm:text-lg">{value}</span>
          <span className="text-[13px] font-bold max-sm:text-xs">{label}</span>
        </p>
        {sub && <p className="text-xs leading-snug font-semibold text-[#606774]">{sub}</p>}
        {fraction !== undefined && (
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[#ebeef4]">
            <span className="block h-full rounded-full" style={{ width: `${Math.round(clamp(fraction) * 100)}%`, background: hex }} />
          </span>
        )}
      </div>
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
    <div className="flex items-center gap-3 rounded-3xl bg-surface py-2 pr-4 pl-2 text-fg shadow-soft backdrop-blur max-sm:gap-2 max-sm:py-1 max-sm:pr-3">
      <ProgressRing fraction={fraction} hex={hex} size={56} stroke={6}>
        <span className="text-[13px] font-semibold tabular-nums">{center}</span>
      </ProgressRing>
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        {sub && <span className="block text-xs font-semibold text-[#606774]">{sub}</span>}
      </span>
    </div>
  )
}

/** For the hero's right side: a big day count and what it counts to. */
export function Countdown({ days, label, hex }: { days: number; label: React.ReactNode; hex: string }) {
  const past = days < 0
  const n = Math.abs(days)
  return (
    <div className="flex items-center gap-3 rounded-3xl bg-surface py-2 pr-4 pl-2 text-fg shadow-soft backdrop-blur max-sm:gap-2 max-sm:py-1 max-sm:pr-3">
      <span className="flex size-14 max-sm:size-10 flex-col items-center justify-center rounded-xl shadow-[0_8px_16px_-10px_rgba(27,34,51,.6)]" style={{ background: past ? '#999fab' : hex, color: past ? '#fff' : onColour(hex) }}>
        {days === 0 ? (
          <b className="text-sm leading-none font-semibold">TODAY</b>
        ) : (
          <>
            <b className="text-xl leading-none font-semibold tabular-nums">{n}</b>
            <span className="text-[11px] font-semibold tracking-wider uppercase">{n === 1 ? 'day' : 'days'}</span>
          </>
        )}
      </span>
      <span>
        <span className="block text-sm font-semibold">{days === 0 ? 'It is today' : past ? 'Ago' : 'To go'}</span>
        <span className="block text-xs font-semibold text-[#606774]">{label}</span>
      </span>
    </div>
  )
}

/** A track from a start day to an end day, with today marked on it. */
export function DateTrack({ start, end, fraction, todayLabel, hex }: { start: { label: string; date: string }; end: { label: string; date: string }; fraction: number; todayLabel: string; hex: string }) {
  const pct = Math.round(clamp(fraction) * 100)
  return (
    <div>
      <div className="relative mx-2 mt-8 h-2 rounded-full bg-[#ebeef4]">
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: hex }} />
        <span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow" style={{ left: `${pct}%`, background: hex }} />
        <span className="absolute -top-8 -translate-x-1/2 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap" style={{ left: `${Math.min(80, Math.max(20, pct))}%`, background: hex, color: onColour(hex) }}>
          {todayLabel}
        </span>
      </div>
      <div className="mt-2.5 flex justify-between text-xs">
        <span>
          <span className="block font-bold text-[#606774]">{start.label}</span>
          <span className="font-semibold">{start.date}</span>
        </span>
        <span className="text-right">
          <span className="block font-bold text-[#606774]">{end.label}</span>
          <span className="font-semibold">{end.date}</span>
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
              'relative flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
              s.state === 'todo' && 'bg-[#ebeef4] text-[#999fab]',
              s.state === 'bad' && 'bg-red-500 text-white',
              s.state === 'now' && 'bg-surface',
            )}
            style={s.state === 'done' ? { background: hex, color: onColour(hex) } : s.state === 'now' ? { color: hex, boxShadow: `inset 0 0 0 2.5px ${hex}` } : undefined}
          >
            {s.state === 'done' ? <Check className="size-4" strokeWidth={3} aria-hidden /> : s.state === 'bad' ? '!' : i + 1}
          </span>
          <span className="min-w-0 pt-0.5">
            <span className={cn('block text-sm font-bold', s.state === 'todo' && 'text-[#999fab]')}>{s.label}</span>
            {s.sub && <span className="block text-xs text-[#606774]">{s.sub}</span>}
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
          className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold transition', t.active ? 'text-white shadow-sm' : 'bg-[#e9eefa] text-[#606774] hover:text-[#1a1f2b]')}
          style={t.active ? { background: hex, color: onColour(hex) } : undefined}
        >
          {t.label}
          {t.count !== undefined && <span className={cn('rounded-full px-1.5 text-[11px] tabular-nums', t.active ? 'bg-white/20' : 'bg-surface')}>{t.count}</span>}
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
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-[#ebeef4]">
        {total > 0 && parts.map((p) => (p.value > 0 ? <span key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.hex }} title={`${p.label}: ${p.value}`} /> : null))}
      </div>
      <ul className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2 text-xs font-semibold text-[#606774]">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: p.hex }} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{p.label}</span>
            <b className="text-[#1a1f2b] tabular-nums">{p.value}</b>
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
          <span className="max-w-full truncate text-[11px] font-bold text-[#606774] tabular-nums">{labels[i]}</span>
        </span>
      ))}
    </div>
  )
}

/** An empty state: a picture, a line, and an optional smaller one. */
export function EmptyState({ art, title, sub, className }: { art: React.ReactNode; title: React.ReactNode; sub?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center rounded-2xl border-2 border-dashed border-[#e5e9f0] bg-[#f8fbfa] px-6 py-8 text-center', className)}>
      {art}
      <p className="mt-3 text-sm font-bold">{title}</p>
      {sub && <p className="mt-0.5 text-xs text-[#606774]">{sub}</p>}
    </div>
  )
}

/** A side-panel block: a small heading and its content. */
export function SideBlock({ title, right, children, className }: { title: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <p className="text-base font-semibold">{title}</p>
        {right && <span className="text-xs font-semibold text-[#606774]">{right}</span>}
      </div>
      {children}
    </div>
  )
}

/** A person's round initial. */
export function Avatar({ name, hex, size = 'md' }: { name: string; hex: string; size?: 'md' | 'lg' }) {
  return (
    <span
      className={cn('flex shrink-0 items-center justify-center rounded-full font-semibold', size === 'lg' ? 'size-12 text-lg shadow-[0_8px_16px_-10px_rgba(27,34,51,.6)]' : 'size-9 text-sm')}
      style={size === 'lg' ? { background: hex, color: onColour(hex) } : { background: `${hex}1f`, color: inkOf(hex) }}
      aria-hidden
    >
      {name.trim()[0]?.toUpperCase() ?? '?'}
    </span>
  )
}

/** A score as a coloured pill: green from 60%, gold from 35%, red below. */
export function ScorePill({ pct, prefix = '' }: { pct: number; prefix?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums', pct >= 60 ? 'bg-emerald-100 text-emerald-800' : pct >= 35 ? 'bg-[#fff2cc] text-[#7a5d00]' : 'bg-red-100 text-red-700')}>
      {prefix}
      {pct}%
    </span>
  )
}
