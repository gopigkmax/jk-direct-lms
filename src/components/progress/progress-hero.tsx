import Link from 'next/link'
import { ArrowLeft, ChartLineUp, Trophy, UsersThree } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'

/**
 * The Progress header: a compact green band with the page's mark, title and today's date, and the
 * Progress tabs on its right (white when picked). A student page passes `back` instead of tabs. Every
 * Progress screen uses it, so the module reads as one place.
 */
export function ProgressHero({
  title,
  tabs,
  back,
}: {
  title: string
  /** Which tab is picked; `staff` names the first one Class instead of My progress. */
  tabs?: { active: 'mine' | 'leaderboard'; staff?: boolean }
  back?: { href: string; label: string }
}) {
  const date = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(new Date())
  const Mark = tabs?.active === 'leaderboard' ? Trophy : tabs?.staff ? UsersThree : ChartLineUp

  return (
    <header className="relative isolate mb-4 overflow-hidden rounded-[1.75rem] p-4 text-white max-sm:mb-2.5 max-sm:rounded-[1.25rem] max-sm:p-3 sm:px-6" style={{ background: 'linear-gradient(120deg,#0a1a3f,#1e3a8a)' }}>
      <span className="pointer-events-none absolute -top-24 -right-10 -z-10 size-64 rounded-full bg-white/[0.07]" aria-hidden />
      <span className="pointer-events-none absolute right-72 -bottom-16 -z-10 size-32 rounded-full bg-white/[0.06]" aria-hidden />
      {back && (
        <Link href={back.href} className="mb-2.5 inline-flex h-8 items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-3 text-[13px] font-bold text-white">
          <ArrowLeft className="size-3.5" weight="bold" aria-hidden /> {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-3 max-sm:gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 max-sm:size-9 max-sm:rounded-xl">
            <Mark className="size-6" weight="fill" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[#ceddfc]">Progress · {date}</p>
            <h1 className="text-[24px] leading-tight font-extrabold max-sm:text-lg tracking-[-0.02em] [overflow-wrap:anywhere] sm:truncate sm:text-[30px]">{title}</h1>
          </div>
        </div>
        {tabs && (
          <nav aria-label="Progress" className="flex shrink-0 gap-1 rounded-full bg-white/15 p-1">
            <HeroTab href="/progress" on={tabs.active === 'mine'} icon={tabs.staff ? UsersThree : ChartLineUp}>
              {tabs.staff ? 'Class' : 'My progress'}
            </HeroTab>
            <HeroTab href="/progress/leaderboard" on={tabs.active === 'leaderboard'} icon={Trophy}>
              Leaderboard
            </HeroTab>
          </nav>
        )}
      </div>
    </header>
  )
}

function HeroTab({ href, on, icon: Icon, children }: { href: string; on: boolean; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={on ? 'page' : undefined}
      className={cn('flex h-10 flex-1 items-center max-sm:h-9 max-sm:text-[13px] justify-center gap-2 rounded-full px-4 text-sm font-bold whitespace-nowrap transition sm:flex-none', on ? 'bg-surface text-fg' : 'text-white hover:bg-white/15')}
    >
      <Icon weight={on ? 'fill' : 'duotone'} className="size-[18px]" aria-hidden />
      {children}
    </Link>
  )
}
