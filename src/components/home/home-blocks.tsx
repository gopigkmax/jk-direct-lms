import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { Icon as PhosphorIcon } from '@phosphor-icons/react'
import { CalendarBlank, Moon, Sun, SunHorizon as SunDim } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { TaskArt } from '@/components/tasks/task-art'
import type { TaskMark, TaskKind } from '@/modules/tasks/domain/task'

/*
 * Home's building blocks. The page is a two-column board: the main column (current affairs, the
 * week's tasks, Smart Topics, the class list) and a side column (PSC news, the figures and chart,
 * the next exam). A new section is a <SectionHead> + content in either column.
 */

export const card = 'rounded-2xl bg-white shadow-[0_1px_2px_rgba(20,21,59,0.04),0_10px_28px_-16px_rgba(20,21,59,0.18)] ring-1 ring-[#ebe4d2]'

/* ── headings ─────────────────────────────────────────────────────────────── */

/** A section title, with chips and links on the right. */
export function SectionHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  )
}

/** A section's "open the page" link: a white pill whose arrow sits in a navy circle; turns navy on hover. */
export function MoreLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-white py-1 pr-1 pl-4 text-[13px] font-bold text-[#14153b] shadow-[0_1px_2px_rgba(20,21,59,0.06)] ring-1 ring-[#e3dcc8] transition hover:bg-[#14153b] hover:text-white hover:ring-[#14153b]"
    >
      {children}
      <span className="flex size-7 items-center justify-center rounded-full bg-[#14153b] text-white transition group-hover:translate-x-0.5 group-hover:bg-[#f2b705] group-hover:text-[#14153b]">
        <ArrowRight className="size-3.5" aria-hidden />
      </span>
    </Link>
  )
}

/** A quiet fact beside a section title, e.g. the week's dates. */
export function MetaChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#f3eee0] px-3.5 text-[12.5px] font-semibold text-[#5c5847]">
      <CalendarBlank weight="duotone" className="size-4 text-[#a86a00]" aria-hidden />
      {children}
    </span>
  )
}

/* ── greeting + hero ──────────────────────────────────────────────────────── */

/** Each part of the day has its own greeting, icon and colours for the welcome band. */
const PART = {
  morning: { hello: 'Good morning', Icon: Sun, band: 'from-[#fff3cf] via-[#fff8e8] to-[#e6f3ff]', glow: 'bg-[#ffc94a]/45', icon: 'bg-[#ffd75a] text-[#8a5a00]', name: 'from-[#e07a00] to-[#c2412d]' },
  afternoon: { hello: 'Good afternoon', Icon: SunDim, band: 'from-[#ffe9d6] via-[#fff6ec] to-[#eef0ff]', glow: 'bg-[#ff9a5c]/35', icon: 'bg-[#ffb27a] text-[#8a3a10]', name: 'from-[#e0531c] to-[#a21caf]' },
  evening: { hello: 'Good evening', Icon: Moon, band: 'from-[#e4e9ff] via-[#f3efff] to-[#fff3dc]', glow: 'bg-[#7aa3ff]/40', icon: 'bg-[#2f3a8f] text-[#ffd75a]', name: 'from-[#2757b8] to-[#6a46c8]' },
} as const

/** The hour in IST decides the greeting (the server runs in UTC). */
export function partOfDay(now: Date): keyof typeof PART {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(now))
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
}

/** A small fact in the welcome band: "5-day streak", "2 tasks left", "LDC in 12 days". */
export interface GreetChip {
  icon: PhosphorIcon
  label: string
  /** The chip's colours: icon tile + text. */
  tone: 'orange' | 'violet' | 'red' | 'green' | 'blue'
}
const CHIP_TONE: Record<GreetChip['tone'], string> = {
  orange: 'bg-[#ffe7d6] text-[#a83a10]',
  violet: 'bg-[#eee8fb] text-[#4b2f9a]',
  red: 'bg-[#fdecea] text-[#9b2c1d]',
  green: 'bg-[#e2f4ec] text-[#0f5a40]',
  blue: 'bg-[#e8eefb] text-[#1d3f87]',
}

/**
 * The welcome band at the top of Home: a soft gradient that follows the time of day, the person's
 * initial in a gold ring, the greeting with the name in colour and a waving hand, a few live chips
 * (streak, work left, next exam), and a tear-off calendar date on the right.
 */
export function TopBar({ name, part, date, chips = [] }: { name: string; part: keyof typeof PART; date: { weekday: string; day: string; month: string }; chips?: GreetChip[] }) {
  const p = PART[part]
  return (
    <header className={cn('relative isolate overflow-hidden rounded-3xl bg-gradient-to-r px-4 py-4 ring-1 ring-[#ebe4d2] sm:px-6 sm:py-5', p.band)}>
      <span className={cn('pointer-events-none absolute -top-16 -left-10 -z-10 size-48 rounded-full blur-3xl', p.glow)} aria-hidden />
      <span className="pointer-events-none absolute -right-10 -bottom-20 -z-10 size-56 rounded-full bg-white/60 blur-3xl" aria-hidden />

      <div className="flex items-center gap-3.5 sm:gap-5">
        {/* Initial in a gold ring */}
        <span className="hidden size-14 shrink-0 rounded-full bg-[conic-gradient(from_200deg,#ffd75a,#f2b705,#b8860b,#ffd75a)] p-[3px] shadow-[0_8px_18px_-8px_rgba(20,21,59,0.45)] sm:block">
          <span className="flex size-full items-center justify-center rounded-full border-2 border-white bg-[#14153b] text-xl font-extrabold text-[#f2b705]">{name[0]?.toUpperCase()}</span>
        </span>

        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-[0.14em] text-[#14153b]/60 uppercase">
            <span className={cn('flex size-5 items-center justify-center rounded-full', p.icon)}>
              <p.Icon weight="fill" className="size-3" aria-hidden />
            </span>
            {p.hello}
          </p>
          <h1 className="serif mt-1 text-[27px] leading-[1.1] font-semibold tracking-tight sm:text-[34px]">
            Hi,{' '}
            <span className={cn('bg-gradient-to-r bg-clip-text pr-1 text-transparent italic', p.name)}>{name}</span>
            <span className="wave ml-1 inline-block origin-[70%_70%]" aria-hidden>
              👋
            </span>
          </h1>
          {chips.length > 0 && (
            <ul className="mt-2.5 flex flex-wrap gap-1.5">
              {chips.map((c) => (
                // One line per chip: a long label is cut with "…" (full text on hover) instead of spilling out of the pill.
                <li key={c.label} title={c.label} className="inline-flex h-7 max-w-full min-w-0 items-center gap-1.5 rounded-full bg-white/80 py-0.5 pr-2.5 pl-0.5 text-[11.5px] font-bold text-[#14153b] shadow-[0_1px_2px_rgba(20,21,59,0.06)] ring-1 ring-white backdrop-blur">
                  <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full', CHIP_TONE[c.tone])}>
                    <c.icon weight="fill" className="size-3.5" aria-hidden />
                  </span>
                  <span className="min-w-0 truncate">{c.label}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Tear-off calendar */}
        <div className="w-[62px] shrink-0 rotate-3 overflow-hidden rounded-2xl bg-white text-center shadow-[0_12px_22px_-12px_rgba(20,21,59,0.45)] ring-1 ring-[#ebe4d2] transition hover:rotate-0 sm:w-[74px]">
          <p className="bg-[#14153b] py-1 text-[10px] font-extrabold tracking-[0.14em] text-[#f2b705]">{date.month}</p>
          <p className="pt-1.5 text-[26px] leading-none font-extrabold text-[#14153b] sm:text-[30px]">{date.day}</p>
          <p className="pt-0.5 pb-1.5 text-[10px] font-bold text-muted-foreground">{date.weekday}</p>
        </div>
      </div>
    </header>
  )
}

/** A circular progress ring with something in the middle. */
export function Ring({ value, total, size = 64, stroke = 7, color = '#2757b8', track = '#e9e4d6', children }: { value: number; total: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode }) {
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

/**
 * The banner at the top of the main column: an eyebrow, a big line, a button or two, and on the right
 * a progress ring with the task drawings around it.
 */
export function Hero({
  eyebrow,
  title,
  actions,
  ring,
}: {
  eyebrow: string
  title: React.ReactNode
  actions?: React.ReactNode
  ring?: { value: number; total: number; big: React.ReactNode; small: string }
}) {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-[linear-gradient(120deg,#14153b_0%,#1f2a78_55%,#2757b8_100%)] px-5 py-6 text-white shadow-[0_20px_44px_-26px_rgba(20,21,59,0.9)] sm:px-7 sm:py-7">
      <span className="pointer-events-none absolute -top-24 right-24 size-64 rounded-full bg-white/[0.06]" aria-hidden />
      <span className="pointer-events-none absolute -right-16 -bottom-28 size-72 rounded-full bg-[#f2b705]/[0.12]" aria-hidden />
      <div className="relative flex items-center gap-5">
        <div className="min-w-0 flex-1">
          <p className="inline-block rounded-md bg-white/10 px-2 py-1 text-[10.5px] font-extrabold tracking-[0.14em] text-[#f2b705] uppercase">{eyebrow}</p>
          <h2 className="serif mt-3 text-[22px] leading-snug font-semibold sm:text-[28px]">{title}</h2>
          {actions && <div className="mt-5 flex flex-wrap gap-2">{actions}</div>}
        </div>
        {ring && (
          <div className="relative hidden shrink-0 sm:block">
            <TaskArt kind="vocabulary" className="absolute -top-3 -left-9 size-12 -rotate-12 drop-shadow-[0_6px_8px_rgba(0,0,0,0.3)]" />
            <TaskArt kind="current_affairs" className="absolute -right-5 -bottom-3 size-12 rotate-12 drop-shadow-[0_6px_8px_rgba(0,0,0,0.3)]" />
            <span className="block rounded-full bg-white/[0.08] p-2.5 ring-1 ring-white/15">
              <Ring value={ring.value} total={ring.total} size={128} stroke={8} color="#f2b705" track="rgba(255,255,255,0.15)">
                <span className="block text-[28px] font-extrabold">{ring.big}</span>
                <span className="mt-1 block text-[10px] font-bold tracking-wide text-white/60 uppercase">{ring.small}</span>
              </Ring>
            </span>
          </div>
        )}
      </div>
    </section>
  )
}

/** A pill button on the hero. */
export function HeroAction({ href, children, primary = false }: { href: string; children: React.ReactNode; primary?: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold transition',
        primary ? 'bg-[#f2b705] text-[#14153b] hover:brightness-105' : 'bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/15',
      )}
    >
      {children}
    </Link>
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
        <div key={f.label} className="flex items-center gap-2.5 rounded-xl bg-[#faf7ef] p-2.5 ring-1 ring-[#f0eadb]">
          <Ring value={f.value} total={f.total} size={46} stroke={6} color={f.color}>
            <span className="block text-[11.5px] font-extrabold" style={{ color: f.color }}>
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

const TASK_LOOK: Record<TaskKind, { top: string; chip: string; bar: string }> = {
  current_affairs: { top: 'from-[#dfe8fb] to-[#c3d4f6]', chip: 'bg-[#e8eefb] text-[#1d3f87]', bar: 'bg-[#2757b8]' },
  maths: { top: 'from-[#fff2d4] to-[#ffe0a0]', chip: 'bg-[#fff2d4] text-[#7a5a00]', bar: 'bg-[#e9a514]' },
  vocabulary: { top: 'from-[#e2f4ec] to-[#bfe6d3]', chip: 'bg-[#e2f4ec] text-[#0f5a40]', bar: 'bg-[#16825d]' },
  exam: { top: 'from-[#eee8fb] to-[#d6c9f6]', chip: 'bg-[#eee8fb] text-[#4b2f9a]', bar: 'bg-[#6a46c8]' },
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
  const tone = { plain: 'text-muted-foreground', good: 'text-[#16825d]', bad: 'text-[#c2412d]', warn: 'text-[#a86a00]' }[statusTone]
  return (
    <Link href={href} className={cn(card, 'group flex w-[10.5rem] shrink-0 snap-start flex-col overflow-hidden p-2 transition hover:-translate-y-0.5 hover:ring-[#14153b]/20 md:w-auto md:shrink')}>
      <span className={cn('relative flex h-20 items-center justify-center rounded-xl bg-gradient-to-br md:h-24', look.top)}>
        <TaskArt kind={kind} className="size-14 md:size-16 drop-shadow-[0_6px_8px_rgba(20,21,59,0.18)] transition group-hover:scale-105" />
        {mark === 'done' && <span className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-[#16825d] text-xs font-black text-white ring-2 ring-white">✓</span>}
        {mark === 'missed' && <span className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-[#e0533d] text-xs font-black text-white ring-2 ring-white">✕</span>}
        {badge && <span className="absolute top-2 right-2 rounded-full bg-[#f2b705] px-2 py-0.5 text-[10px] font-extrabold text-[#14153b]">{badge}</span>}
      </span>
      <span className="flex flex-1 flex-col px-1.5 pt-2.5 pb-1">
        <span className={cn('self-start rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold tracking-wide uppercase', look.chip)}>{SHORT_NAME[kind]}</span>
        <span className="mt-1.5 line-clamp-2 text-[13.5px] leading-snug font-bold">{title}</span>
        <span className={cn('mt-0.5 text-[11.5px] font-semibold', tone)}>{status}</span>
        <span className="mt-auto flex items-center gap-2 pt-3">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#ece6d6]">
            <span className={cn('block h-full rounded-full', look.bar)} style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
          </span>
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#14153b] text-white transition group-hover:bg-[#2757b8]">
            <ArrowRight className="size-3.5" aria-hidden />
          </span>
        </span>
      </span>
    </Link>
  )
}
