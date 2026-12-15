import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { CalendarBlank, MoonStars, Sun, SunHorizon } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { TaskArt } from '@/components/tasks/task-art'
import { card } from '@/components/app-shell/module-ui'
import type { TaskMark, TaskKind } from '@/modules/tasks/domain/task'

/*
 * Home's building blocks, in the Pastel look: a greeting, three big feature cards, the two live news
 * boxes, then the week's tasks and the figures. A new section is a <SectionHead> + content.
 */

export { card }

/* ── headings ─────────────────────────────────────────────────────────────── */

/** A section title, with chips and links on the right. */
export function SectionHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  )
}

/** A section's "open the page" link: a white pill whose arrow sits in a navy circle; turns navy on hover. */
export function MoreLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-surface py-1 pr-1 pl-4 text-[13px] font-semibold text-fg shadow-soft"
    >
      {children}
      <span className="flex size-8 items-center justify-center rounded-full bg-night text-on-night transition group-hover:translate-x-0.5">
        <ArrowRight className="size-3.5" aria-hidden />
      </span>
    </Link>
  )
}

/** A quiet fact beside a section title, e.g. the week's dates. */
export function MetaChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-[12.5px] font-semibold text-fg-2">
      <CalendarBlank weight="duotone" className="size-4" aria-hidden />
      {children}
    </span>
  )
}

/* ── greeting + feature cards ─────────────────────────────────────────────── */

/** The hour in IST decides the greeting (the server runs in UTC). */
export function partOfDay(now: Date): 'morning' | 'afternoon' | 'evening' {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(now))
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
}

const PART_LOOK = {
  morning: { icon: SunHorizon, disc: 'bg-butter', glow: 'bg-butter' },
  afternoon: { icon: Sun, disc: 'bg-butter', glow: 'bg-butter' },
  evening: { icon: MoonStars, disc: 'bg-lilac', glow: 'bg-lilac' },
} as const

/** The top of Home: a greeting panel with the time of day, the name, today's date tile and (for staff) an action. */
export function Greeting({ name, part, date, children }: { name: string; part: ReturnType<typeof partOfDay>; date: { weekday: string; day: string; month: string }; children?: React.ReactNode }) {
  const { icon: Icon, disc, glow } = PART_LOOK[part]
  return (
    <header className="relative isolate overflow-hidden rounded-3xl bg-surface shadow-soft">
      {/* Soft shapes in the corners, coloured by the time of day. */}
      <span aria-hidden className={cn('absolute -top-20 -left-16 -z-10 size-48 rounded-full opacity-60 blur-2xl', glow)} />
      <span aria-hidden className="absolute -right-8 -bottom-20 -z-10 size-36 rounded-full bg-peri opacity-60" />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 sm:gap-x-4 sm:px-5">
        <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-full', disc)}>
          <Icon weight="duotone" className="size-6" aria-hidden />
        </span>
        <h1 className="min-w-0 flex-1 leading-tight">
          <span className="block text-[13px] font-medium text-fg-2">Good {part},</span>
          <span className="block truncate text-[22px] font-semibold tracking-[-0.01em] sm:text-2xl">{name}</span>
        </h1>
        <p className="flex shrink-0 items-center gap-2 rounded-full bg-canvas py-1 pr-3 pl-1 sm:pr-4">
          <span className="flex size-9 items-center justify-center rounded-full bg-night text-sm font-semibold text-on-night">{date.day}</span>
          <span className="text-[13px] font-semibold">
            <span className="sm:hidden">{date.weekday.slice(0, 3)}</span>
            <span className="hidden sm:inline">
              {date.weekday} <span className="font-medium text-fg-2">· {date.month}</span>
            </span>
          </span>
        </p>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </header>
  )
}

export interface Feature {
  tone: 'sage' | 'lilac' | 'peri'
  eyebrow: string
  title: string
  /** A short figure on a white pill, top right. */
  chip: string
  /** 0–100 for the bar; null hides it. */
  progress: number | null
  action: string
  href: string
}

const FEATURE_BG = { sage: 'bg-sage', lilac: 'bg-lilac', peri: 'bg-peri' } as const

/** One of Home's three main cards, the biggest things on the page: what it is, where it stands, and the button that opens it. */
export function FeatureCard({ feature: f, icon: Icon }: { feature: Feature; icon: React.ElementType }) {
  return (
    <Link href={f.href} className={cn('group relative isolate flex flex-col overflow-hidden rounded-[1.9rem] p-5 text-fg transition hover:-translate-y-0.5 md:min-h-[15rem] lg:p-6', FEATURE_BG[f.tone])}>
      <Icon weight="duotone" aria-hidden className="absolute -top-6 -right-7 -z-10 size-44 -rotate-12 opacity-[0.09]" />
      <span className="flex items-start justify-between gap-3">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-surface">
          <Icon weight="duotone" className="size-7" aria-hidden />
        </span>
        <span className="rounded-full bg-surface px-3.5 py-1.5 text-[13px] font-semibold">{f.chip}</span>
      </span>
      <span className="mt-auto block pt-4">
        <span className="block truncate text-[13px] font-medium text-sub">{f.eyebrow}</span>
        <span className="mt-0.5 line-clamp-2 text-[21px] leading-snug font-semibold lg:text-2xl">{f.title}</span>
      </span>
      {f.progress !== null && (
        <span className="mt-3 block h-2 overflow-hidden rounded-full bg-surface/70">
          <span className="block h-full rounded-full bg-night" style={{ width: `${Math.max(0, Math.min(100, f.progress))}%` }} />
        </span>
      )}
      <span className="mt-3 flex items-center justify-between gap-3">
        <span className="text-sm font-semibold">{f.action}</span>
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-night text-on-night transition group-hover:translate-x-0.5">
          <ArrowRight className="size-5" aria-hidden />
        </span>
      </span>
    </Link>
  )
}

/** A circular progress ring with something in the middle. */
export function Ring({ value, total, size = 64, stroke = 7, color = '#2757b8', track = 'var(--jk-track)', children }: { value: number; total: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode }) {
  const r = 32 - stroke / 2
  const c = 2 * Math.PI * r
  const frac = total > 0 ? Math.min(1, Math.max(0, value / total)) : 0
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 64 64" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {frac > 0 && <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} />}
      </svg>
      <span className="relative text-center leading-none">{children}</span>
    </span>
  )
}

/* ── the four figure cards ────────────────────────────────────────────────── */

export interface RingFigure {
  value: number
  total: number
  /** Inside the ring: "11/16", "78%", "3". */
  big: React.ReactNode
  /** Under `big`, inside the ring (small): "days". */
  unit?: string
  label: string
  color: string
}

/** Four compact tiles, two by two (they sit inside a card): a ring and a label each. */
export function RingFigures({ items, className }: { items: RingFigure[]; className?: string }) {
  return (
    <div className={cn('grid grid-cols-2 gap-2', className)}>
      {items.map((f) => (
        <div key={f.label} className="flex items-center gap-2.5 rounded-[1.25rem] bg-canvas p-3">
          <Ring value={f.value} total={f.total} size={46} stroke={6} color={f.color}>
            <span className="block text-[11.5px] font-semibold" style={{ color: f.color }}>
              {f.big}
            </span>
            {f.unit && <span className="mt-px block text-[8px] font-bold text-muted-foreground">{f.unit}</span>}
          </Ring>
          <p className="min-w-0 text-[11.5px] leading-tight font-bold">{f.label}</p>
        </div>
      ))}
    </div>
  )
}

/* ── weekly task cards ────────────────────────────────────────────────────── */

const TASK_LOOK: Record<TaskKind, { top: string; bar: string }> = {
  current_affairs: { top: 'bg-peri', bar: 'bg-[#2757b8]' },
  maths: { top: 'bg-butter', bar: 'bg-[#e9a514]' },
  vocabulary: { top: 'bg-sage', bar: 'bg-[#4f6cae]' },
  exam: { top: 'bg-lilac', bar: 'bg-[#6a46c8]' },
}
export const SHORT_NAME: Record<TaskKind, string> = { current_affairs: 'Current affairs', maths: 'Maths', vocabulary: 'Vocabulary', exam: 'Exam' }

/**
 * One weekly task as a card: a tinted top with the task's drawing, a kind chip, the name, a status
 * line, and a bar along the bottom with a round arrow.
 */
export function TaskCard({ href, kind, title, status, statusTone = 'plain', progress, badge, mark }: {
  href: string
  kind: TaskKind
  title: string
  status: string
  statusTone?: 'plain' | 'good' | 'bad' | 'warn'
  /** 0–100 for the bar along the bottom. */
  progress: number
  /** Top-right of the picture, e.g. "3 to check". */
  badge?: string
  mark?: TaskMark
}) {
  const look = TASK_LOOK[kind]
  const tone = { plain: 'text-muted-foreground', good: 'text-[#4f6cae]', bad: 'text-[#c2412d]', warn: 'text-[#a86a00]' }[statusTone]
  return (
    <Link href={href} className={cn(card, 'group flex w-[17rem] shrink-0 snap-start items-center gap-3 p-2.5 transition hover:-translate-y-0.5 md:w-auto md:shrink')}>
      <span className={cn('relative flex size-16 shrink-0 items-center justify-center rounded-2xl', look.top)}>
        <TaskArt kind={kind} className="size-11 drop-shadow-[0_4px_6px_rgba(20,21,59,0.18)]" />
        {mark === 'done' && <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-[#4f6cae] text-[11px] font-semibold text-white">✓</span>}
        {mark === 'missed' && <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-[#e0533d] text-[11px] font-semibold text-white">✕</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2 text-[11.5px] font-medium text-fg-2">
          {SHORT_NAME[kind]}
          {badge && <span className="rounded-full bg-butter px-2 text-[11px] font-semibold text-fg">{badge}</span>}
        </span>
        <span className="block truncate text-[13.5px] font-semibold">{title}</span>
        <span className={cn('block truncate text-[11.5px] font-semibold', tone)}>{status}</span>
        <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-canvas">
          <span className={cn('block h-full rounded-full', look.bar)} style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </span>
      </span>
    </Link>
  )
}
