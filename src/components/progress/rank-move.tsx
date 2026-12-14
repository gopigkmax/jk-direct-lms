import { cn } from '@/lib/utils'
import type { RankMove as Move } from '@/modules/mentorship/domain/gamification'

/** A green up or red down arrow beside a rank that moved since yesterday; nothing if it held. */
export function RankMove({ move, className }: { move?: Move; className?: string }) {
  if (!move) return null
  const up = move === 'up'
  return (
    <span role="img" aria-label={up ? 'Moved up since yesterday' : 'Moved down since yesterday'} className={cn('shrink-0 text-xs leading-none', up ? 'text-emerald-600' : 'text-red-600', className)}>
      {up ? '▲' : '▼'}
    </span>
  )
}
