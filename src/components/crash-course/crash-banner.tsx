import Link from 'next/link'
import { Sym } from '@/components/porcelain/ui'
import type { CrashBanner } from '@/modules/crash-course/application/crash-course'

/**
 * The crash course advert at the top of Home, shown to everyone while the director has it switched on.
 * One short strip, so Home still fits on a laptop screen.
 */
export function CrashCourseBanner({ banner, manager }: { banner: CrashBanner; manager: boolean }) {
  return (
    <Link
      href="/crash-course"
      className="group relative isolate mb-3 flex items-center gap-3 overflow-hidden rounded-[1.5rem] px-4 py-3 text-white shadow-soft transition hover:brightness-110 max-sm:rounded-[1.25rem] sm:gap-5 sm:px-7 xl:mb-4 xl:h-24 xl:py-0"
      style={{ background: 'linear-gradient(115deg,#0a1a3f 0%,#1e3a8a 62%,#2c4fb4 100%)' }}
    >
      <span className="pointer-events-none absolute -top-16 right-24 -z-10 size-48 rounded-full bg-[#f2b705]/35 blur-2xl max-sm:right-4" aria-hidden />
      <span className="pointer-events-none absolute -right-6 -bottom-14 -z-10 size-36 rounded-full border-[18px] border-white/[0.07]" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-[#f2b705] px-2.5 text-[11px] font-extrabold tracking-wide text-[#0a1a3f]">
            <span className="size-1.5 rounded-full bg-[#0a1a3f] motion-safe:animate-pulse" aria-hidden />
            CRASH COURSE
          </span>
          {banner.countdown && <span className="inline-flex h-6 items-center rounded-full bg-white/15 px-2.5 text-[11px] font-bold">{banner.countdown}</span>}
          {manager && <span className="hidden h-6 items-center rounded-full border border-white/30 px-2.5 text-[11px] font-bold sm:inline-flex">Manage</span>}
        </div>
        <p className="truncate text-lg leading-tight font-extrabold tracking-[-0.01em] sm:text-2xl">{banner.heading}</p>
        {banner.subtitle && <p className="mt-0.5 truncate text-xs font-medium text-[#d6e2ff] sm:text-sm">{banner.subtitle}</p>}
      </div>
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f2b705] text-[#0a1a3f] transition group-hover:translate-x-0.5 sm:hidden">
        <Sym name="arrow_forward" className="text-[20px]" />
      </span>
      <span className="hidden h-11 shrink-0 items-center gap-2 rounded-full bg-[#f2b705] px-5 text-sm font-extrabold whitespace-nowrap text-[#0a1a3f] transition group-hover:translate-x-0.5 sm:inline-flex">
        Start preparing <Sym name="arrow_forward" className="text-[18px]" />
      </span>
    </Link>
  )
}
