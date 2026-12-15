import { Crown } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import type { PointsRow } from '@/modules/progress/domain/points'
import { SectionTitle, card } from '@/components/app-shell/module-ui'
import { StreakFire } from '@/components/smart-topics/badges'
import { RankMove } from './rank-move'

/** How many make the board: kept short on purpose. */
const TOP = 3

/** Gold, silver, bronze rank chips. */
const MEDAL = ['bg-[#f2b705] text-[color:var(--pc-on-color)]', 'bg-[#d5d9e4] text-[#1a1f2b]', 'bg-[#c98b5a] text-white'] as const

const initialOf = (name: string) => (name.trim()[0] ?? '?').toUpperCase()

function Row({ r, best, you }: { r: PointsRow; best: number; you: boolean }) {
  return (
    <li className={cn('flex items-center gap-3 rounded-xl px-2 py-2', you && 'bg-[#fff2cc] ring-1 ring-[#f2b705]/50')}>
      <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums', MEDAL[r.rank - 1] ?? 'bg-[#ebeef4] text-[#606774]')}>{r.rank}</span>
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold', you ? 'bg-night text-on-night' : 'bg-[#e9eefa] text-[#1b3380]')}>{initialOf(r.name)}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={cn('truncate text-sm', you ? 'font-semibold' : 'font-bold')}>{you ? 'You' : r.name}</span>
          {r.rank === 1 && <Crown weight="fill" className="size-3.5 shrink-0 text-[#f2b705]" aria-label="First" />}
          <StreakFire streak={r.streak} />
          {you && <RankMove move={r.move} />}
        </span>
        <span className="mt-1 flex h-1 overflow-hidden rounded-full bg-[#ebeef4]" aria-hidden>
          <span className="h-full bg-[#1e3a8a]" style={{ width: `${(r.smart / best) * 100}%` }} />
          <span className="h-full bg-[#0f766e]" style={{ width: `${(r.tasks / best) * 100}%` }} />
        </span>
      </span>
      <b className="shrink-0 text-sm font-semibold tabular-nums">
        {r.total} <span className="text-[11px] font-bold text-[#898f9c]">pts</span>
      </b>
    </li>
  )
}

/** The top three in slim rows, and your own row under them if you are further down. */
export function TopList({ rows, meId }: { rows: PointsRow[]; meId: string | null }) {
  const best = Math.max(1, rows[0]?.total ?? 1)
  const top = rows.slice(0, TOP)
  const me = meId ? rows.find((r) => r.id === meId) : undefined
  const meBelow = me && !top.includes(me) ? me : null
  return (
    <section className={cn(card, 'p-4 sm:p-5')}>
      <SectionTitle
        title={`Top ${Math.min(TOP, rows.length)}`}
        right={
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-[#1e3a8a]" aria-hidden /> Smart Topics
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-[#0f766e]" aria-hidden /> Tasks
            </span>
          </span>
        }
      />
      <ol>
        {top.map((r) => (
          <Row key={r.id} r={r} best={best} you={r.id === meId} />
        ))}
      </ol>
      {meBelow && (
        <ol className="mt-1 border-t border-dashed border-[#e5e9f0] pt-1">
          <Row r={meBelow} best={best} you />
        </ol>
      )}
    </section>
  )
}
