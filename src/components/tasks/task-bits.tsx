import Link from 'next/link'
import { Check, X } from 'lucide-react'
import { Calculator, Exam, Newspaper, Translate } from '@phosphor-icons/react/dist/ssr'
import { duo, type AppIcon } from '@/components/icons'
import { TaskArt } from './task-art'
import { cn } from '@/lib/utils'
import { STATUS_LABEL, daysBetween, shortDate, weekLabel, type TaskKind, type TaskMark, type TaskStatus } from '@/modules/tasks/domain/task'
import type { WeekTag } from '@/modules/tasks/application/use-cases'

export const ICONS: Record<TaskKind, AppIcon> = {
  current_affairs: duo(Newspaper),
  maths: duo(Calculator),
  vocabulary: duo(Translate),
  exam: duo(Exam),
}

export const SHORT: Record<TaskKind, string> = {
  current_affairs: 'Current affairs',
  maths: 'Maths',
  vocabulary: 'Vocabulary',
  exam: 'Exam',
}

/** Each task has its own colour, used for its icon tile, top stripe and bars. */
export const ACCENT: Record<TaskKind, { solid: string; soft: string; text: string; bar: string; wash: string; ring: string }> = {
  current_affairs: { solid: 'bg-[#c92f5a]', soft: 'bg-[#fde1e8]', text: 'text-[#c92f5a]', bar: 'bg-[#c92f5a]', wash: 'bg-blush', ring: '#c92f5a' },
  maths: { solid: 'bg-[#7a5d00]', soft: 'bg-[#fff2cc]', text: 'text-[#7a5d00]', bar: 'bg-[#f2b705]', wash: 'bg-butter', ring: '#f2b705' },
  vocabulary: { solid: 'bg-[#1a6fae]', soft: 'bg-[#dcedfa]', text: 'text-[#1a6fae]', bar: 'bg-[#1a6fae]', wash: 'bg-peri', ring: '#1a6fae' },
  exam: { solid: 'bg-[#1b3380]', soft: 'bg-[#dfe5f5]', text: 'text-[#1b3380]', bar: 'bg-[#1b3380]', wash: 'bg-sage', ring: '#1b3380' },
}

/**
 * A task's picture: its illustrated sticker (TaskArt), sized by `className`. Callers' tile styling
 * (background, shadow, rounding) is dropped — the drawing carries its own colour and depth.
 */
export function KindIcon({ kind, className }: { kind: TaskKind; className?: string; solid?: boolean }) {
  return (
    <span className={cn('relative block size-11 shrink-0', className, 'rounded-none bg-transparent shadow-none [&_svg]:size-full')}>
      <TaskArt kind={kind} className="size-full drop-shadow-[0_3px_4px_rgba(20,21,59,0.12)]" />
    </span>
  )
}

const TONE: Record<TaskStatus, string> = {
  upcoming: 'bg-muted text-muted-foreground',
  open: 'bg-[#2757b8]/10 text-[#2757b8]',
  due_today: 'bg-[#f2b705]/30 text-[#6b4f00]',
  overdue: 'bg-red-100 text-red-700',
  missed: 'bg-red-100 text-red-700',
  no_questions: 'bg-muted text-muted-foreground',
  in_progress: 'bg-[#f2b705]/30 text-[#6b4f00]',
  submitted: 'bg-sky-100 text-sky-800',
  late: 'bg-orange-100 text-orange-700',
  redo: 'bg-red-100 text-red-700',
  done: 'bg-emerald-100 text-emerald-700',
}

export function StatusChip({ status, className }: { status: TaskStatus; className?: string }) {
  return <span className={cn('inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap', TONE[status], className)}>{STATUS_LABEL[status]}</span>
}

/**
 * "Due today", "Due tomorrow", "Due Thu 26 Nov", "Opens Sun 29 Nov". An exam opens when its paper is
 * uploaded, its set day at the latest: "Opens by Sun 29 Nov", then "Closes Sun 29 Nov".
 */
export function whenLabel(t: { opensOn: string; dueOn: string; kind: TaskKind }, today: string): string {
  const until = daysBetween(today, t.opensOn)
  if (until > 0) return `${t.kind === 'exam' ? 'Opens by' : 'Opens'} ${shortDate(t.opensOn)}`
  const d = daysBetween(today, t.dueOn)
  if (t.kind === 'exam') return d === 0 ? 'Closes today' : d === 1 ? 'Closes tomorrow' : `${d < 0 ? 'Closed' : 'Closes'} ${shortDate(t.dueOn)}`
  if (d === 0) return 'Due today'
  if (d === 1) return 'Due tomorrow'
  return `${d < 0 ? 'Was due' : 'Due'} ${shortDate(t.dueOn)}`
}

const card = 'rounded-[1.75rem] bg-surface shadow-soft'

/** A white card. */
export function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn(card, 'p-4 sm:p-5', className)}>{children}</section>
}

/** A "window": a card with a title bar, for every section on a task page. */
export function Window({ title, right, className, bodyClassName, children }: { title: React.ReactNode; right?: React.ReactNode; className?: string; bodyClassName?: string; children: React.ReactNode }) {
  return (
    <section className={cn(card, 'overflow-hidden', className)}>
      <header className="flex items-center gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
        <h2 className="flex-1 truncate text-base font-semibold">{title}</h2>
        {right !== undefined && <div className="shrink-0 text-sm text-muted-foreground">{right}</div>}
      </header>
      <div className={cn('p-4 sm:p-5', bodyClassName)}>{children}</div>
    </section>
  )
}

// ── week cards ───────────────────────────────────────────────────────────────

const MARK_LABEL: Record<TaskMark, string> = { done: 'done', missed: 'missed', open: 'to do', upcoming: 'not open yet' }

/** One task's circle on a week card: a tick, a cross, or its icon while still to do. */
export function MarkDot({ kind, mark }: { kind: TaskKind; mark: TaskMark }) {
  const Icon = ICONS[kind]
  return (
    <span
      title={`${SHORT[kind]}: ${MARK_LABEL[mark]}`}
      aria-label={`${SHORT[kind]}: ${MARK_LABEL[mark]}`}
      className={cn(
        'flex size-7 items-center justify-center rounded-full',
        mark === 'done' && 'bg-emerald-500 text-white',
        mark === 'missed' && 'bg-red-500 text-white',
        mark === 'open' && `border-2 border-dashed border-current bg-surface ${ACCENT[kind].text}`,
        mark === 'upcoming' && 'bg-[#EEF0F5] text-[#9a9db0]',
      )}
    >
      {mark === 'done' ? <Check className="size-4" strokeWidth={3} aria-hidden /> : mark === 'missed' ? <X className="size-4" strokeWidth={3} aria-hidden /> : <Icon className="size-3.5" aria-hidden />}
    </span>
  )
}

/** For staff: how much of the class handed a task in, as a ring with the count inside. */
export function ShareDot({ kind, handedIn, total, upcoming }: { kind: TaskKind; handedIn: number; total: number; upcoming: boolean }) {
  const Icon = ICONS[kind]
  const frac = total ? handedIn / total : 0
  const r = 13
  const c = 2 * Math.PI * r
  const label = `${SHORT[kind]}: ${handedIn} of ${total}`
  if (upcoming) {
    return (
      <span title={label} aria-label={`${SHORT[kind]}: not open yet`} className="flex size-7 items-center justify-center rounded-full bg-muted text-muted-foreground/50">
        <Icon className="size-3.5" aria-hidden />
      </span>
    )
  }
  if (total > 0 && handedIn === total) {
    return (
      <span title={label} aria-label={label} className="flex size-7 items-center justify-center rounded-full bg-emerald-500 text-white">
        <Check className="size-4" strokeWidth={3} aria-hidden />
      </span>
    )
  }
  return (
    <span title={label} aria-label={label} className="relative flex size-7 items-center justify-center">
      <svg viewBox="0 0 32 32" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx="16" cy="16" r={r} fill="none" stroke="currentColor" strokeWidth="3" className="text-muted" />
        <circle cx="16" cy="16" r={r} fill="none" stroke={ACCENT[kind].ring} strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} />
      </svg>
      <span className="text-[11px] font-bold">{handedIn}</span>
    </span>
  )
}

const TAG: Record<WeekTag, { text: string; className: string } | null> = {
  this: { text: 'Now', className: 'bg-butter text-fg' },
  next: { text: 'Next', className: 'bg-peri text-fg' },
  past: null,
}

/** A week on the board: its dates, a tag for this/next week, and four circles. */
export function WeekCard({ href, startsOn, tag, selected, summary, children }: { href: string; startsOn: string; tag: WeekTag; selected: boolean; summary: string; children: React.ReactNode }) {
  const t = TAG[tag]
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'flex w-44 shrink-0 snap-start flex-col gap-2.5 rounded-3xl px-3.5 py-3 transition max-sm:w-[calc(50%-0.3125rem)] max-sm:gap-1.5 max-sm:rounded-2xl max-sm:px-2.5 max-sm:py-2',
        selected ? 'bg-night text-on-night' : cn(card, 'hover:-translate-y-0.5', tag === 'past' && 'opacity-80'),
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm leading-tight font-bold">{weekLabel(startsOn)}</span>
        {t ? <span className={cn('shrink-0 rounded-full px-1.5 py-0.5 text-[11px] leading-none font-bold', t.className)}>{t.text}</span> : <span className={cn('shrink-0 text-[11px] font-semibold', selected ? 'opacity-70' : 'text-muted-foreground')}>{summary}</span>}
      </div>
      <div className="flex justify-between">{children}</div>
    </Link>
  )
}

/** The row of week cards. Reversed so it opens scrolled to the newest (next week) on the right. */
export function WeekRow({ children }: { children: React.ReactNode }) {
  return <div className="-mx-4 flex snap-x flex-row-reverse gap-2.5 overflow-x-auto px-4 pt-1 pb-2 sm:mx-0 sm:px-0 [&>*:first-child]:mr-auto">{children}</div>
}
