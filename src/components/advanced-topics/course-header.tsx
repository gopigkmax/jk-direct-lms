import Link from 'next/link'
import { ArrowLeft, GraduationCap } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * The module's slim banner: back, the name, and on the right at most two small facts. On a desktop it runs
 * the full width and also carries the figures (`facts`) and the section tabs, so they need no rows of their own.
 */
export function CourseHeader({ back, title, sub, right, facts, tabs }: { back: { href: string; label: string }; title: string; sub?: string | null; right?: React.ReactNode; /** Desktop only: the phone shows these below. */ facts?: { label: string; value: React.ReactNode }[]; /** Desktop only. */ tabs?: React.ReactNode }) {
  return (
    <header className="mb-3 flex items-center gap-3 rounded-3xl p-3 text-white sm:p-4 lg:mb-4 lg:gap-4 lg:rounded-[1.75rem] lg:px-6 lg:py-5" style={{ background: 'linear-gradient(120deg,#0a1a3f,#1e3a8a)' }}>
      <Link href={back.href} aria-label={back.label} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25">
        <ArrowLeft className="size-5" aria-hidden />
      </Link>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#f2b705] text-[#0a1a3f] max-sm:hidden lg:size-14">
        <GraduationCap className="size-6 lg:size-7" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="text-lg leading-tight font-extrabold [overflow-wrap:anywhere] sm:text-2xl xl:text-3xl">{title}</h1>
        {sub && <p className="truncate text-sm font-medium text-[#d6e2ff] max-sm:hidden lg:mt-0.5 lg:text-base">{sub}</p>}
      </div>
      {facts && (
        <dl className={cn('hidden shrink-0 divide-x divide-white/20', tabs ? 'xl:flex' : 'lg:flex')}>
          {facts.map((f) => (
            <div key={f.label} className="flex flex-col-reverse px-5 text-center">
              <dt className="text-xs font-semibold text-[#d6e2ff]">{f.label}</dt>
              <dd className="text-2xl leading-tight font-extrabold tabular-nums">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {right && <div className="flex shrink-0 flex-col items-end gap-1 text-[11px] font-bold">{right}</div>}
      {tabs && <div className="hidden shrink-0 lg:block">{tabs}</div>}
    </header>
  )
}
