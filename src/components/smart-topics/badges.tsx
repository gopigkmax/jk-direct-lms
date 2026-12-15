import { Flame, Medal as MedalIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { hasStreakFire, type Medal } from '@/modules/mentorship/domain/gamification'

const MEDAL_STYLE: Record<Medal, { ring: string; label: string }> = {
  gold: { ring: 'bg-linear-to-br from-[#ffb27a] via-[#f2b705] to-[#c99700] text-[#1a1f2b]', label: 'Gold: quickest to save this day' },
  silver: { ring: 'bg-linear-to-br from-[#f1f6f4] via-[#cdd3dd] to-[#999fab] text-[#1a1f2b]', label: 'Silver: second quickest' },
  bronze: { ring: 'bg-linear-to-br from-[#f1c39c] via-[#c98b5a] to-[#9a5f33] text-white', label: 'Bronze: third quickest' },
}

/** A gold, silver or bronze speed medal. */
export function MedalBadge({ medal, size = 'sm', className }: { medal: Medal; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const s = MEDAL_STYLE[medal]
  const box = size === 'lg' ? 'size-14' : size === 'md' ? 'size-8' : 'size-5'
  const icon = size === 'lg' ? 'size-7' : size === 'md' ? 'size-4' : 'size-3'
  return (
    <span title={s.label} aria-label={s.label} className={cn('inline-flex shrink-0 items-center justify-center rounded-full shadow-[inset_0_-2px_0_rgba(0,0,0,0.15)]', box, s.ring, className)}>
      <MedalIcon className={icon} strokeWidth={2.4} aria-hidden />
    </span>
  )
}

/** The streak fire next to a name: shows from 5 days in a row, gone the day the streak breaks. */
export function StreakFire({ streak, showCount = true, className }: { streak: number; showCount?: boolean; className?: string }) {
  if (!hasStreakFire(streak)) return null
  return (
    <span title={`${streak} days in a row`} aria-label={`${streak}-day streak`} className={cn('inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-[#f0507b] tabular-nums', className)}>
      <Flame className="size-3.5 fill-[#f2b705] text-[#f0507b]" aria-hidden />
      {showCount && streak}
    </span>
  )
}
