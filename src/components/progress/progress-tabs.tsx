import Link from 'next/link'
import { ChartLineUp, Trophy } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'

/** The two views of Progress: your own results, and the class leaderboard. */
export function ProgressTabs({ active }: { active: 'mine' | 'leaderboard' }) {
  const tab = (on: boolean) =>
    cn(
      'flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition sm:flex-none',
      on ? 'bg-[#0e8aa3] text-white shadow-[0_8px_18px_-10px_rgba(14,138,163,0.9)]' : 'text-[#3b4057] hover:bg-[#E0F4F7]',
    )
  return (
    <nav aria-label="Progress" className="mb-5 flex gap-1 rounded-2xl bg-white p-1 shadow-[0_0_0_1px_#e6e8f0] sm:inline-flex">
      <Link href="/progress" aria-current={active === 'mine' ? 'page' : undefined} className={tab(active === 'mine')}>
        <ChartLineUp weight="duotone" className="size-[18px]" aria-hidden /> My progress
      </Link>
      <Link href="/progress/leaderboard" aria-current={active === 'leaderboard' ? 'page' : undefined} className={tab(active === 'leaderboard')}>
        <Trophy weight="duotone" className="size-[18px]" aria-hidden /> Leaderboard
      </Link>
    </nav>
  )
}
