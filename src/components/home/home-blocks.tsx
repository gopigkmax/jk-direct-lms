import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { Fire, Moon as PhMoon, Sparkle, Sun as PhSun, SunHorizon, Target as PhTarget, Trophy as PhTrophy, XCircle as PhXCircle } from '@phosphor-icons/react/dist/ssr'
import { duo } from '@/components/icons'
import { StickerIcon } from '@/components/sticker-icon'

const Flame = duo(Fire)
const Moon = duo(PhMoon)
const Sun = duo(PhSun)
const SunDim = duo(SunHorizon)
import { cn } from '@/lib/utils'
import { TaskArt } from '@/components/tasks/task-art'
import type { TaskMark, TaskKind } from '@/modules/tasks/domain/task'

/** The block heading: a title and a quiet note on the right. */
export function BlockHead({ title, note, href }: { title: string; note?: React.ReactNode; href?: string }) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-3">
      <h2 className="text-[15px] font-extrabold tracking-tight sm:text-base">{title}</h2>
      {href ? (
        <Link href={href} className="inline-flex items-center gap-1 text-xs font-bold text-[#2757b8] hover:underline">
          {note} <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      ) : (
        note && <span className="text-xs font-bold text-muted-foreground">{note}</span>
      )}
    </div>
  )
}

const PART = {
  morning: { hello: 'Good morning', Icon: Sun },
  afternoon: { hello: 'Good afternoon', Icon: SunDim },
  evening: { hello: 'Good evening', Icon: Moon },
} as const

/** The hour in IST decides the greeting (the server runs in UTC). */
export function partOfDay(now: Date): keyof typeof PART {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(now))
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
}

/**
 * The top of Home: the date, a serif greeting with the name in blue italic, and an avatar in a gold
 * ring that carries the streak.
 */
export function Greeting({ name, dateLabel, part, streak }: { name: string; dateLabel: string; part: keyof typeof PART; streak: number | null }) {
  const { hello, Icon } = PART[part]
  return (
    <header className="flex items-center gap-4">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-[#b07400] uppercase">
          <Icon className="size-3.5" aria-hidden /> {dateLabel}
        </p>
        <h1 className="serif mt-1.5 text-[28px] leading-[1.08] font-semibold tracking-tight sm:text-4xl">
          {hello},<br className="sm:hidden" /> <span className="text-[#2757b8] italic">{name}</span>
        </h1>
      </div>
      <div className="relative shrink-0">
        <span className="block size-14 rounded-full bg-[conic-gradient(from_200deg,#ffd75a,#f2b705,#b8860b,#ffd75a)] p-[3px] sm:size-16">
          <span className="flex size-full items-center justify-center rounded-full border-2 border-background bg-[#14153b] text-xl font-extrabold text-[#f2b705] sm:text-2xl">
            {name[0]?.toUpperCase()}
          </span>
        </span>
        {streak !== null && streak > 0 && (
          <span className="absolute -right-1.5 -bottom-1 flex items-center gap-0.5 rounded-full bg-white py-0.5 pr-2 pl-1.5 text-[11px] font-extrabold shadow-[0_2px_6px_rgba(20,21,59,0.18)]" title={`${streak}-day streak`}>
            <Flame className="size-3.5 text-[#ff7a1a]" aria-hidden />
            {streak}
          </span>
        )}
      </div>
    </header>
  )
}

const tile = 'rounded-[22px] bg-white p-3.5 shadow-[0_1px_3px_rgba(20,21,59,0.06)] ring-1 ring-[#ece6d6] sm:p-4'

/** A small line chart of the student's exam scores, newest on the right. */
function Spark({ points }: { points: number[] }) {
  if (points.length < 2) return <div className="h-9 w-full rounded-lg bg-[repeating-linear-gradient(90deg,#f1efe7_0_6px,transparent_6px_10px)]" aria-hidden />
  const max = 100
  const step = 120 / (points.length - 1)
  const d = points.map((p, i) => `${(i * step).toFixed(1)},${(34 - (p / max) * 30).toFixed(1)}`).join(' ')
  return (
    <svg viewBox="0 0 120 36" className="h-9 w-full" aria-hidden>
      <polyline points={d} fill="none" stroke="#16825d" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export interface SmartTopicsSummary {
  dayNumber: number
  title: string | null
  href: string
  done: number
  missed: number
  /** Quick-check accuracy, 0–100 (null before any check). */
  accuracy: number | null
  /** Exam percentages in order, for the trend line. */
  examTrend: number[]
  streak: number
  rank: number | null
  doneToday: boolean
}

/** Smart Topics on Home: today's topic on the ink tile with the 90-day bar, then accuracy, streak, rank and missed. */
export function SmartTopicsBlock({ s }: { s: SmartTopicsSummary }) {
  const toGo = Math.max(0, 90 - s.done - s.missed)
  const last = s.examTrend.at(-1)
  const prev = s.examTrend.at(-2)
  return (
    <section>
      <BlockHead title="Smart Topics" note={`Day ${s.dayNumber} of 90`} />
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <Link href={s.href} className="group relative col-span-3 overflow-hidden rounded-[22px] bg-[#14153b] p-4 text-white sm:p-5 lg:col-span-4">
          <span className="serif pointer-events-none absolute -top-8 -right-3 text-[8.5rem] leading-none font-bold text-white/[0.06] sm:text-[10rem]" aria-hidden>
            {s.dayNumber}
          </span>
          <span className="pointer-events-none absolute -bottom-24 -left-10 size-56 rounded-full bg-[#2757b8]/30 blur-2xl" aria-hidden />
          <p className="relative text-[10.5px] font-bold tracking-[0.14em] text-[#f2b705] uppercase">{s.doneToday ? 'Done today' : 'Today'}</p>
          <p className="serif relative mt-1 max-w-[85%] text-[21px] leading-tight font-semibold sm:text-2xl">{s.title ?? 'Topic coming soon'}</p>
          <div className="relative mt-4 flex gap-[3px]" aria-label={`${s.done} done, ${s.missed} missed, ${toGo} to go`}>
            <i className="h-2 rounded-full bg-[#f2b705]" style={{ flex: Math.max(s.done, 0.001) }} />
            {s.missed > 0 && <i className="h-2 rounded-full bg-[#e0705f]" style={{ flex: s.missed }} />}
            <i className="h-2 rounded-full bg-white/15" style={{ flex: Math.max(toGo, 0.001) }} />
          </div>
          <div className="relative mt-3 flex items-center justify-between gap-3">
            <p className="text-xs text-white/70">
              <b className="text-white">{s.done}</b> done · <b className="text-[#ff9b8a]">{s.missed}</b> missed · {toGo} to go
            </p>
            <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#f2b705] px-4 text-[13px] font-bold text-[#14153b] transition group-hover:brightness-105">
              {s.doneToday ? 'Open' : 'Start'} <ArrowRight className="size-4" aria-hidden />
            </span>
          </div>
        </Link>

        <div className={cn(tile, 'col-span-3 flex items-center gap-4 lg:col-span-1 lg:block')}>
          <div className="min-w-24">
            <p className="text-[10.5px] font-bold tracking-wide text-muted-foreground uppercase">Accuracy</p>
            <p className="text-2xl leading-tight font-extrabold">{s.accuracy !== null ? `${s.accuracy}%` : '–'}</p>
            {last !== undefined && prev !== undefined ? (
              <p className={cn('text-[11px] font-bold', last >= prev ? 'text-[#16825d]' : 'text-[#c2412d]')}>
                {last >= prev ? '+' : ''}
                {last - prev} last exam
              </p>
            ) : (
              <p className="text-[11px] font-semibold text-muted-foreground">quick checks</p>
            )}
          </div>
          <div className="flex-1 lg:mt-2">
            <Spark points={s.examTrend} />
          </div>
        </div>
        <div className={tile}>
          <StickerIcon icon={Fire} tone="orange" className="size-9" />
          <p className="mt-2 text-[22px] leading-none font-extrabold">{s.streak}</p>
          <p className="mt-0.5 text-[10.5px] font-bold text-muted-foreground">day streak</p>
        </div>
        <div className={cn(tile, 'bg-[#e8eefb] ring-[#d5e0f7]')}>
          <StickerIcon icon={PhTrophy} tone="blue" className="size-9" />
          <p className="mt-2 text-[22px] leading-none font-extrabold text-[#2757b8]">{s.rank ? `#${s.rank}` : '–'}</p>
          <p className="mt-0.5 text-[10.5px] font-bold text-[#1d3f87]">this week</p>
        </div>
        <div className={cn(tile, s.missed > 0 ? 'bg-[#fdecea] ring-[#f6d3cd]' : '')}>
          {s.missed > 0 ? <StickerIcon icon={PhXCircle} tone="red" className="size-9" /> : <StickerIcon icon={PhTarget} tone="green" className="size-9" />}
          <p className={cn('mt-2 text-[22px] leading-none font-extrabold', s.missed > 0 && 'text-[#c2412d]')}>{s.missed}</p>
          <p className={cn('mt-0.5 text-[10.5px] font-bold', s.missed > 0 ? 'text-[#9b2c1d]' : 'text-muted-foreground')}>days missed</p>
        </div>
      </div>
    </section>
  )
}

/** For someone not in a Smart Topics programme yet. */
export function SmartTopicsWaiting() {
  return (
    <section>
      <BlockHead title="Smart Topics" />
      <Link href="/smart-topics" className="relative flex items-center gap-4 overflow-hidden rounded-[22px] bg-[#14153b] p-5 text-white">
        <StickerIcon icon={Sparkle} tone="gold" className="size-12" />
        <span className="min-w-0 flex-1">
          <span className="serif block text-xl font-semibold">Your 90 days start soon</span>
          <span className="block text-xs text-white/65">Your coordinator will add you to a programme</span>
        </span>
        <ArrowRight className="size-5 shrink-0 text-[#f2b705]" aria-hidden />
      </Link>
    </section>
  )
}

const TASK_TINT: Record<TaskKind, { bg: string; ring: string; sub: string }> = {
  current_affairs: { bg: 'bg-[#e8eefb]', ring: 'ring-[#2757b8]', sub: 'text-[#1d3f87]' },
  maths: { bg: 'bg-[#fff2d4]', ring: 'ring-[#d98a00]', sub: 'text-[#7a5a00]' },
  vocabulary: { bg: 'bg-[#e2f4ec]', ring: 'ring-[#16825d]', sub: 'text-[#0f5a40]' },
  exam: { bg: 'bg-[#eee8fb]', ring: 'ring-[#6a46c8]', sub: 'text-[#4b2f9a]' },
}
const SHORT_NAME: Record<TaskKind, string> = { current_affairs: 'Current affairs', maths: 'Maths', vocabulary: 'Vocabulary', exam: 'Exam' }

export interface TaskTileData {
  id: string
  kind: TaskKind
  mark: TaskMark
  /** A short line under the name: "due today", "Sunday", "78%" … */
  sub: string
  /** Needs doing today: drawn with a ring. */
  urgent: boolean
}

/** The week's four tasks as tiles: done is green with a tick, missed red, the one due today ringed. */
export function WeeklyTasksBlock({ tasks, done, weekLabel }: { tasks: TaskTileData[]; done: number; weekLabel: string }) {
  return (
    <section>
      <BlockHead title="Weekly tasks" note={`${done} of ${tasks.length} · ${weekLabel}`} />
      <div className={cn(tile, 'p-2.5 sm:p-3')}>
        <div className="grid grid-cols-4 gap-2">
          {tasks.map((t) => {
            const tint = TASK_TINT[t.kind]
            const isDone = t.mark === 'done'
            const missed = t.mark === 'missed'
            return (
              <Link
                key={t.id}
                href={`/tasks/${t.id}`}
                className={cn(
                  'flex min-h-[5.5rem] flex-col items-center justify-center rounded-2xl px-1 py-2.5 text-center transition hover:brightness-[0.98] sm:min-h-24',
                  isDone ? 'bg-[#e2f4ec]' : missed ? 'bg-[#fdecea]' : tint.bg,
                  t.urgent && !isDone && cn('ring-2 ring-inset', tint.ring),
                )}
              >
                {/* The task's illustration, with a tick or cross badge once it is decided. */}
                <span className="relative">
                  <TaskArt kind={t.kind} className={cn('size-11 drop-shadow-[0_3px_4px_rgba(20,21,59,0.12)] sm:size-12', (isDone || missed) && 'opacity-90')} />
                  {(isDone || missed) && (
                    <span className={cn('absolute -right-1 -bottom-0.5 flex size-5 items-center justify-center rounded-full text-[11px] font-black text-white ring-2 ring-white', isDone ? 'bg-[#16825d]' : 'bg-[#e0533d]')}>
                      {isDone ? '✓' : '✕'}
                    </span>
                  )}
                </span>
                <span className="mt-1.5 text-[11px] leading-tight font-bold">{SHORT_NAME[t.kind]}</span>
                <span className={cn('text-[10px] leading-tight font-semibold', isDone ? 'text-[#0f5a40]' : missed ? 'text-[#9b2c1d]' : tint.sub)}>{t.sub}</span>
              </Link>
            )
          })}
        </div>
      </div>
    </section>
  )
}
