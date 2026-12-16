import Link from 'next/link'
import { ArrowLeft, GraduationCap } from 'lucide-react'

/** The module's slim banner: back, the name, and on the right at most two small facts. */
export function CourseHeader({ back, title, sub, right }: { back: { href: string; label: string }; title: string; sub?: string | null; right?: React.ReactNode }) {
  return (
    <header className="mb-3 flex items-center gap-3 rounded-3xl p-3 text-white sm:p-4" style={{ background: 'linear-gradient(120deg,#0a1a3f,#1e3a8a)' }}>
      <Link href={back.href} aria-label={back.label} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/15">
        <ArrowLeft className="size-5" aria-hidden />
      </Link>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#f2b705] text-[#0a1a3f] max-sm:hidden">
        <GraduationCap className="size-6" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="text-lg leading-tight font-extrabold [overflow-wrap:anywhere] sm:text-2xl">{title}</h1>
        {sub && <p className="truncate text-sm font-medium text-[#d6e2ff] max-sm:hidden">{sub}</p>}
      </div>
      {right && <div className="flex shrink-0 flex-col items-end gap-1 text-[11px] font-bold">{right}</div>}
    </header>
  )
}
