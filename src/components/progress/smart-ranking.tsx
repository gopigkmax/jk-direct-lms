import Link from 'next/link'
import { cn } from '@/lib/utils'
import { card, tint } from '@/components/porcelain/ui'
import type { StudentAnalysis } from '@/modules/mentorship/application/use-cases'

/** Gold, silver and bronze for the top three places. */
const PLACE = ['#ffc53d', '#c9d3e6', '#ffb893'] as const

/** Every student of one Smart Topics programme, ranked by points (ties share a place). */
export function SmartRanking({ students }: { students: StudentAnalysis[] }) {
  const ranked = [...students].sort((a, b) => (b.standing?.points ?? 0) - (a.standing?.points ?? 0) || a.name.localeCompare(b.name))
  return (
    <section className={cn(card, 'mx-auto max-w-3xl p-3 sm:p-4')}>
      <div className="mb-2 flex items-center justify-between gap-3 px-1">
        <h2 className="text-[15px] font-extrabold">
          {students.length} {students.length === 1 ? 'student' : 'students'}
        </h2>
        <Link href="/progress/leaderboard" className="text-[13px] font-bold text-[#1b3380] hover:underline">
          All points
        </Link>
      </div>
      {ranked.length === 0 ? (
        <p className="py-8 text-center text-sm font-semibold text-fg-2">No students yet</p>
      ) : (
        <ol className="space-y-1">
          {ranked.map((s) => {
            const rank = s.standing?.rank ?? null
            const top = rank !== null && rank <= 3
            return (
              <li key={s.enrolmentId} className="flex items-center gap-3 rounded-2xl px-2.5 py-2" style={top ? { background: tint(PLACE[rank - 1], 18) } : undefined}>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold tabular-nums" style={top ? { background: PLACE[rank - 1], color: '#161320' } : { background: 'var(--jk-track)' }}>
                  {rank ?? '–'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{s.name}</span>
                  <span className="block text-[11.5px] font-semibold text-fg-2 tabular-nums">
                    {s.analysis.attended} days · streak {s.standing?.streak ?? 0}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <b className="block text-base leading-tight font-extrabold tabular-nums">{s.standing?.points ?? 0}</b>
                  <span className="text-[11px] font-semibold text-fg-2">points</span>
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
