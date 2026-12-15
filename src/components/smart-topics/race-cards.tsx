import Link from 'next/link'
import { ArrowRight, Crown, Trophy, Zap } from 'lucide-react'
import { RankMove } from '@/components/progress/rank-move'
import { cn } from '@/lib/utils'
import type { FastRow } from '@/modules/mentorship/application/use-cases'
import { SPEED_BONUS_BY_RANK, formatStudyTime, type RankMove as Move } from '@/modules/mentorship/domain/gamification'
import { MedalBadge, StreakFire } from './badges'

/** Gold, silver and bronze. */
const PLACE = ['#ffc53d', '#c9d3e6', '#ffb893'] as const
const INK = '#161320'
/** The two dark panels: deep emerald for the standings, ember for the race. Same in both themes. */
const PITCH = 'radial-gradient(120% 140% at 0% 0%, #3f588f 0%, #253457 45%, #182239 100%)'
const EMBER = 'radial-gradient(120% 140% at 100% 0%, #6b2a0c 0%, #2a1710 50%, #17110f 100%)'

const initialOf = (name: string) => (name.trim()[0] ?? '?').toUpperCase()

/** A short dark scoreboard with its own slanted heading; a shine crosses it now and then. */
function Panel({ id, title, icon: Icon, accent, background, aside, className, children }: { id?: string; title: string; icon: React.ElementType; accent: string; background: string; aside?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={cn('relative flex min-w-0 scroll-mt-28 flex-col justify-center gap-2 overflow-hidden rounded-3xl p-3 text-white shadow-soft sm:px-4', className)} style={{ background }}>
      <span className="race-shine pointer-events-none absolute inset-y-0 w-24 -skew-x-12 bg-linear-to-r from-transparent via-white/10 to-transparent" aria-hidden />
      <div className="relative flex items-center gap-2">
        <span className="flex size-7 shrink-0 -skew-x-6 items-center justify-center rounded-lg" style={{ background: accent, color: INK }}>
          <Icon className="size-4" strokeWidth={2.6} aria-hidden />
        </span>
        <h2 className="min-w-0 truncate pr-1 text-[17px] leading-none font-extrabold tracking-wide uppercase italic">{title}</h2>
        <span className="h-[3px] min-w-4 flex-1 rounded-full" style={{ background: `linear-gradient(90deg, ${accent}, transparent)` }} aria-hidden />
        {aside && <span className="shrink-0 rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-bold tabular-nums">{aside}</span>}
      </div>
      <div className="relative">{children}</div>
    </section>
  )
}

export interface PodiumRow {
  id: string
  name: string
  points: number
  streak?: number
  rank: number
}

/**
 * The top three as three short plates (a big outlined place number behind each, a crown on first), then
 * one line about you. Empty places stay open, asking to be taken.
 */
export function PodiumCard({ rows, mine, total, move, rival, className }: { rows: PodiumRow[]; mine: PodiumRow | null; total: number; move?: Move; rival: { name: string; gap: number } | null; className?: string }) {
  const podium = rows.filter((r) => r.points > 0).slice(0, 3)
  const onTop = mine && podium[0]?.id === mine.id
  const line = !mine
    ? null
    : mine.points === 0
      ? 'Finish a day to take a place'
      : onTop
        ? 'You are leading'
        : rival
          ? `${rival.gap} points to pass ${rival.name}`
          : null

  return (
    <Panel id="rank" title="Leaderboard" icon={Trophy} accent={PLACE[0]} background={PITCH} aside={`${total} ${total === 1 ? 'student' : 'students'}`} className={className}>
      <ol className="grid grid-cols-3 gap-1.5">
        {[0, 1, 2].map((i) => {
          const r = podium[i]
          const you = r && r.id === mine?.id
          return (
            <li key={i} className="race-run relative flex min-w-0 flex-col items-center overflow-hidden rounded-2xl border px-1 py-1.5 text-center sm:flex-row sm:gap-2 sm:px-2 sm:text-left" style={{ borderColor: `${PLACE[i]}${r ? 'aa' : '40'}`, background: i === 0 ? 'rgba(255,197,61,0.16)' : 'rgba(255,255,255,0.07)', animationDelay: `${i * 0.1}s` }}>
              <span className="pointer-events-none absolute -right-0.5 -bottom-3 text-5xl leading-none font-extrabold text-transparent italic opacity-40" style={{ WebkitTextStroke: `1.5px ${PLACE[i]}` }} aria-hidden>
                {i + 1}
              </span>
              <span className="relative shrink-0">
                {i === 0 && <Crown className="race-crown absolute -top-2 -right-2 z-10 size-4 fill-[#ffc53d] text-[#ffc53d]" aria-hidden />}
                <span className={cn('flex size-8 items-center justify-center rounded-full text-[13px] font-extrabold', !r && 'border-2 border-dashed')} style={r ? { background: PLACE[i], color: INK, boxShadow: you ? '0 0 0 3px #fff' : undefined } : { borderColor: PLACE[i], color: PLACE[i] }}>
                  {r ? initialOf(r.name) : '?'}
                </span>
              </span>
              <span className="relative w-full min-w-0 sm:w-auto">
                <span className="flex items-center justify-center gap-1 sm:justify-start">
                  <span className="truncate text-[12.5px] font-bold">{r ? (you ? 'You' : r.name) : 'Open'}</span>
                  {r && <StreakFire streak={r.streak ?? 0} showCount={false} />}
                </span>
                <span className="block text-[11px] font-bold tabular-nums" style={{ color: PLACE[i] }}>
                  {r ? `${r.points} pts` : mine ? 'Take it' : 'Empty'}
                </span>
              </span>
            </li>
          )
        })}
      </ol>
      {mine && (
        <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-white/85">
          <b className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-extrabold tabular-nums" style={{ color: INK }}>
            You · {mine.points > 0 ? `#${mine.rank} · ` : ''}
            {mine.points} pts
          </b>
          <RankMove move={move} />
          <span className="min-w-0 truncate">{line}</span>
        </p>
      )}
    </Panel>
  )
}

/** One runner: a lightning trail that reaches further the quicker they were. */
function Lane({ place, row, best }: { place: number; row: FastRow; best: number }) {
  // The fastest reaches the end; nobody is drawn further back than a third of the way.
  const reach = Math.max(33, Math.round((best / Math.max(1, row.seconds)) * 100))
  const colour = place <= 3 ? PLACE[place - 1] : '#f2b705'
  return (
    <li className="flex items-center gap-2">
      <span className="flex w-4 shrink-0 justify-center text-[11px] font-extrabold tabular-nums" style={{ color: colour }}>
        {row.medal ? <MedalBadge medal={row.medal} className="size-4" /> : place}
      </span>
      <span className={cn('w-16 shrink-0 truncate text-[12.5px] font-bold', row.mine && 'text-[#ffb27a]')}>{row.mine ? 'You' : row.name}</span>
      <span className="relative h-2 min-w-0 flex-1 rounded-full bg-white/10">
        <span className="race-run absolute inset-y-0 left-0 rounded-full" style={{ width: `${reach}%`, background: `linear-gradient(90deg, transparent, ${colour})`, animationDelay: `${place * 0.12}s` }}>
          <span className="absolute top-1/2 right-0 size-2.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-white" style={{ boxShadow: `0 0 10px 3px ${colour}` }} aria-hidden />
        </span>
      </span>
      <b className="w-14 shrink-0 text-right text-[12.5px] font-extrabold italic tabular-nums">{formatStudyTime(row.seconds)}</b>
    </li>
  )
}

/** The quickest to save the day, drawn as a short race. With nobody in yet, the gold is there to take. */
export function SpeedRunCard({ dayNumber, top, mineSeconds, start, className }: { dayNumber: number; top: FastRow[]; mineSeconds: number | null; /** Students: where to go to run it. */ start?: string; className?: string }) {
  const first = top.slice(0, 3).map((row, i) => ({ row, place: i + 1 }))
  const myPlace = top.findIndex((r) => r.mine) + 1
  const lanes = myPlace > 3 ? [...first, { row: top[myPlace - 1], place: myPlace }] : first
  const best = top[0]?.seconds ?? 0

  return (
    <Panel title="Speed run" icon={Zap} accent="#f2b705" background={EMBER} aside={`Day ${dayNumber}`} className={className}>
      {lanes.length === 0 ? (
        <div className="relative flex min-h-12 items-center gap-3">
          {/* Speed streaks rushing past, waiting for a runner. */}
          <span className="race-wind absolute inset-x-0 top-1 h-0.5 opacity-40" style={{ background: 'repeating-linear-gradient(90deg, #f2b705 0 24px, transparent 24px 60px)' }} aria-hidden />
          <span className="race-wind absolute inset-x-0 bottom-1 h-0.5 opacity-25" style={{ background: 'repeating-linear-gradient(90deg, #ffc53d 0 14px, transparent 14px 46px)' }} aria-hidden />
          <Zap className="race-ready relative size-9 shrink-0 fill-[#ffc53d] text-[#ffc53d]" aria-hidden />
          <p className="relative min-w-0 flex-1">
            <span className="block text-[15px] leading-tight font-extrabold italic">{start ? 'Gold is free' : 'No runners yet'}</span>
            <span className="block text-xs font-semibold text-white/75">First finish wins +{SPEED_BONUS_BY_RANK[0]} points</span>
          </p>
          {start && mineSeconds === null && (
            <Link href={start} className="relative inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#f2b705] px-4 text-[13px] font-extrabold" style={{ color: INK }}>
              Run <ArrowRight className="messy-nudge size-3.5" aria-hidden />
            </Link>
          )}
        </div>
      ) : (
        <ol className="grid gap-1.5">
          {lanes.map((l) => (
            <Lane key={l.place} place={l.place} row={l.row} best={best} />
          ))}
        </ol>
      )}
    </Panel>
  )
}
