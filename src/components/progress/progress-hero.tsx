import Link from 'next/link'
import { ArrowLeft, CalendarBlank, ChartLineUp, Trophy, UsersThree } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'

/** The app's navy with its gold and blue light: the same ground as the sidebar and the phone top bar. */
const INK_BG =
  'bg-[#14153b] bg-[radial-gradient(110%_90%_at_0%_0%,rgba(242,183,5,0.14),transparent_55%),radial-gradient(80%_120%_at_100%_100%,rgba(39,87,184,0.45),transparent_60%)]'

/**
 * The Progress header: one navy banner with the page's mark and title, today's date
 * as a chip, and the Progress tabs along its foot (gold when picked). A student page passes `back`
 * instead of tabs. Every Progress screen uses it, so the module reads as one place.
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
    <header className={cn('relative mb-5 overflow-hidden rounded-3xl text-white shadow-[0_18px_40px_-24px_rgba(20,21,59,0.8)] sm:mb-6', INK_BG)}>
      {/* A faint rising line behind the title */}
      <svg aria-hidden viewBox="0 0 400 120" preserveAspectRatio="none" className="pointer-events-none absolute right-0 bottom-0 h-full w-2/3 opacity-[0.16]">
        <path d="M0 105 C 60 100, 90 70, 140 76 S 220 40, 270 48 S 350 12, 400 8" fill="none" stroke="#f2b705" strokeWidth="2.5" />
        <path d="M0 105 C 60 100, 90 70, 140 76 S 220 40, 270 48 S 350 12, 400 8 L 400 120 L 0 120 Z" fill="url(#hero-fade)" />
        <defs>
          <linearGradient id="hero-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f2b705" stopOpacity="0.5" />
            <stop offset="1" stopColor="#f2b705" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="relative px-5 pt-5 pb-4 sm:px-7 sm:pt-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {back && (
              <Link href={back.href} className="mb-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[13px] font-semibold text-white/85 ring-1 ring-white/15 transition hover:bg-white/15 hover:text-white">
                <ArrowLeft className="size-3.5" weight="bold" aria-hidden /> {back.label}
              </Link>
            )}
            <div className="flex items-center gap-3.5">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-[#ffd75a] via-[#f2b705] to-[#d99a00] text-[#14153b] shadow-[0_8px_20px_-8px_rgba(242,183,5,0.6)] sm:size-14">
                <Mark className="size-6 sm:size-7" weight="fill" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold tracking-[0.18em] text-[#f2b705] uppercase">
                  Progress<span className="font-semibold tracking-[0.08em] text-white/55 sm:hidden"> · {date}</span>
                </p>
                <h1 className="mt-0.5 text-[26px] [overflow-wrap:anywhere] sm:truncate leading-tight font-black tracking-[-0.03em] sm:text-[32px]">{title}</h1>
              </div>
            </div>
          </div>
          <span className="hidden h-9 shrink-0 items-center gap-2 rounded-full sm:inline-flex bg-white/10 px-3.5 text-[13px] font-bold text-white ring-1 ring-white/15 backdrop-blur-sm">
            <CalendarBlank className="size-4 text-[#f2b705]" weight="duotone" aria-hidden />
            {date}
          </span>
        </div>

        {tabs && (
          <nav aria-label="Progress" className="mt-5 flex gap-1 rounded-2xl bg-white/[0.07] p-1 ring-1 ring-white/10 sm:inline-flex">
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
      className={cn(
        'flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition sm:flex-none',
        on ? 'bg-[#f2b705] text-[#14153b] shadow-[0_6px_16px_-8px_rgba(242,183,5,0.8)]' : 'text-white/75 hover:bg-white/[0.08] hover:text-white',
      )}
    >
      <Icon weight={on ? 'fill' : 'duotone'} className="size-[18px]" aria-hidden />
      {children}
    </Link>
  )
}
