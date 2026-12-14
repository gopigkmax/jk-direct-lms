import { Crown } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import type { PointsRow } from '@/modules/progress/domain/points'
import { SectionTitle, card } from '@/components/app-shell/module-ui'
import { StreakFire } from '@/components/smart-topics/badges'
import { RankMove } from './rank-move'

/** How many make the board: kept short on purpose. */
const TOP = 3

/** Gold, silver, bronze rank chips. */
const MEDAL = ['bg-[#ff8a3d] text-[color:var(--pc-on-color)]', 'bg-[#d5d9e4] text-[#13231e]', 'bg-[#c98b5a] text-white'] as const

const initialOf = (name: string) => (name.trim()[0] ?? '?').toUpperCase()

function Row({ r, best, you }: { r: PointsRow; best: number; you: boolean }) {
  return (
    <li className={cn('flex items-center gap-3 rounded-xl px-2 py-2', you && 'bg-[#fff0e2] ring-1 ring-[#ff8a3d]/50')}>
      <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums', MEDAL[r.rank - 1] ?? 'bg-[#e9f0ed] text-[#5a6b65]')}>{r.rank}</span>
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold', you ? 'bg-night text-on-night' : 'bg-[#eaf4f0] text-[#0b7a55]')}>{initialOf(r.name)}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={cn('truncate text-sm', you ? 'font-semibold' : 'font-bold')}>{you ? 'You' : r.name}</span>
          {r.rank === 1 && <Crown weight="fill" className="size-3.5 shrink-0 text-[#ff8a3d]" aria-label="First" />}
          <StreakFire streak={r.streak} />
          {you && <RankMove move={r.move} />}
        </span>
        <span className="mt-1 flex h-1 overflow-hidden rounded-full bg-[#e9f0ed]" aria-hidden>
          <span className="h-full bg-[#0e9f6e]" style={{ width: `${(r.smart / best) * 100}%` }} />
          <span className="h-full bg-[#2f9be6]" style={{ width: `${(r.tasks / best) * 100}%` }} />
        </span>
      </span>
      <b className="shrink-0 text-sm font-semibold tabular-nums">
        {r.total} <span className="text-[11px] font-bold text-[#83938d]">pts</span>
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
              <span className="size-2 rounded-full bg-[#0e9f6e]" aria-hidden /> Smart Topics
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-[#2f9be6]" aria-hidden /> Tasks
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
        <ol className="mt-1 border-t border-dashed border-[#e2ebe7] pt-1">
          <Row r={meBelow} best={best} you />
        </ol>
      )}
    </section>
  )
}
