import { Crown } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import type { PointsRow } from '@/modules/progress/domain/points'
import { SectionTitle, card } from '@/components/app-shell/module-ui'

/** Gold, silver, bronze. */
const PLACE = [
  { ring: 'ring-[#f2b705]', block: 'bg-[#f2b705] text-[#14153b]', height: 'h-20' },
  { ring: 'ring-[#c3c8d6]', block: 'bg-[#c3c8d6] text-[#14153b]', height: 'h-14' },
  { ring: 'ring-[#c98b5a]', block: 'bg-[#c98b5a] text-white', height: 'h-10' },
] as const

const initialOf = (name: string) => (name.trim()[0] ?? '?').toUpperCase()

/** The top three on a navy podium: second, first, third, left to right. */
export function Podium({ rows, meId }: { rows: PointsRow[]; meId: string | null }) {
  const top = rows.slice(0, 3)
  const order = [top[1], top[0], top[2]]
  return (
    <section className="relative overflow-hidden rounded-2xl bg-[#14153b] bg-[radial-gradient(70%_90%_at_50%_0%,rgba(242,183,5,0.18),transparent_65%)] px-3 pt-5 text-white shadow-[0_14px_34px_-18px_rgba(20,21,59,0.8)] sm:px-6">
      <p className="text-center text-[11px] font-bold tracking-[0.18em] text-[#f2b705] uppercase">Top of the class</p>
      <div className="mt-4 grid grid-cols-3 items-end gap-2 sm:gap-4">
        {order.map((r, i) => {
          if (!r) return <span key={i} />
          const place = PLACE[Math.min(r.rank, 3) - 1]
          const first = r.rank === 1
          return (
            <div key={r.id} className="flex min-w-0 flex-col items-center">
              {first && <Crown weight="fill" className="mb-1 size-6 text-[#f2b705] drop-shadow-[0_0_8px_rgba(242,183,5,0.6)]" aria-hidden />}
              <span
                className={cn(
                  'flex items-center justify-center rounded-full font-extrabold ring-[3px] ring-offset-2 ring-offset-[#14153b]',
                  place.ring,
                  first ? 'size-16 text-2xl' : 'size-12 text-lg',
                  r.id === meId ? 'bg-[#f2b705] text-[#14153b]' : 'bg-[#1f2150]',
                )}
              >
                {initialOf(r.name)}
              </span>
              <span className="mt-2 w-full truncate text-center text-sm font-extrabold">{r.id === meId ? 'You' : r.name}</span>
              <span className="text-xs font-semibold text-white/65 tabular-nums">{r.total} pts</span>
              <span className={cn('mt-2 flex w-full items-start justify-center rounded-t-xl pt-1.5 text-lg font-black tabular-nums', place.block, place.height)}>{r.rank}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** Everyone, ranked: place, initial, name with what they've done, a bar against the leader, points. */
export function RankList({ rows, meId }: { rows: PointsRow[]; meId: string | null }) {
  const best = Math.max(1, rows[0]?.total ?? 1)
  return (
    <section className={cn(card, 'p-4 sm:p-5')}>
      <SectionTitle title="Everyone" right={`${rows.length} ${rows.length === 1 ? 'student' : 'students'}`} />
      <ol className="space-y-1">
        {rows.map((r) => {
          const you = r.id === meId
          return (
            <li key={r.id} className={cn('flex items-center gap-3 rounded-xl px-2 py-2.5', you ? 'bg-[#FFF6DC] ring-1 ring-[#f2b705]/50' : 'odd:bg-[#F7F8FB]')}>
              <span className="w-6 shrink-0 text-center text-sm font-black text-[#8a8a9c] tabular-nums">{r.rank}</span>
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold',
                  you ? 'bg-[#14153b] text-[#f2b705]' : 'bg-[#E0F4F7] text-[#0a6f84]',
                  r.rank <= 3 && cn('ring-2 ring-offset-1 ring-offset-white', PLACE[r.rank - 1].ring),
                )}
              >
                {initialOf(r.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className={cn('truncate text-sm', you ? 'font-extrabold' : 'font-bold')}>{you ? 'You' : r.name}</span>
                  <span className="hidden shrink-0 text-[11.5px] font-semibold text-[#8a8a9c] min-[400px]:inline">
                    {r.daysDone} days · {r.tasksDone} tasks
                  </span>
                </span>
                <span className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-[#EEF0F5]" aria-hidden>
                  <span className="h-full bg-[#0e8aa3]" style={{ width: `${(r.smart / best) * 100}%` }} />
                  <span className="h-full bg-[#6a46c8]" style={{ width: `${(r.tasks / best) * 100}%` }} />
                </span>
              </span>
              <span className="shrink-0 text-right">
                <b className="block text-base leading-tight font-extrabold tabular-nums">{r.total}</b>
                <span className="text-[10.5px] font-bold text-[#8a8a9c]">pts</span>
              </span>
            </li>
          )
        })}
      </ol>
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#5f6178]">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-[#0e8aa3]" aria-hidden /> Smart Topics
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-[#6a46c8]" aria-hidden /> Tasks
        </span>
      </p>
    </section>
  )
}
