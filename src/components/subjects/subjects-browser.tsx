'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { FileText, ListChecks, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { inkOf } from '@/lib/readable'
import { SUBJECT_GROUPS, type SubjectGroup } from '@/modules/subjects/domain/subjects'
import type { SubjectCard } from '@/modules/subjects/application/use-cases'
import { GROUP_LOOK, SUBJECT_ICONS, SubjectWatermark, pillarBackground } from './look'
import { GroupArt } from './group-art'

/**
 * A subject as a pillar: tall and narrow, its own full-colour gradient, the area's illustration
 * along the bottom and the subject's icon large and faint behind. Name and counts at the foot,
 * then the two ways in: Notes and Quizzes.
 */
function Pillar({ s, index, staff }: { s: SubjectCard; index: number; staff: boolean }) {
  const look = GROUP_LOOK[s.group]
  const progress = !staff && s.quizzes > 0 ? Math.round((s.taken / s.quizzes) * 100) : null
  return (
    <article
      className="group relative flex h-[15.5rem] w-[9.25rem] shrink-0 snap-start flex-col overflow-hidden rounded-[26px] text-white transition duration-300 hover:-translate-y-1 sm:h-[17rem] sm:w-[10.5rem]"
      style={{ background: pillarBackground(s.group, index), boxShadow: `0 14px 28px -18px ${look.hex}` }}
    >
      <SubjectWatermark icon={s.icon} className="-top-3 -right-6 size-32 text-white opacity-[0.12] transition-transform duration-500 group-hover:rotate-6" />
      <GroupArt group={s.group} className="absolute inset-x-0 bottom-12 h-24 w-full text-white opacity-[0.2] transition-transform duration-500 group-hover:scale-105" />

      <Link href={`/subjects/${s.key}`} className="relative flex flex-1 flex-col p-3.5">
        <span className="flex items-start justify-between">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-white/[0.16] ring-1 ring-white/25 backdrop-blur-sm">
            <SubjectIconGlyph icon={s.icon} />
          </span>
          {s.bestAvg !== null && !staff && <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold" style={{ color: inkOf(look.hex) }}>{s.bestAvg}%</span>}
        </span>
        <span className="mt-auto">
          <span className={cn('display block text-[17px] leading-[1.1] font-bold drop-shadow-sm sm:text-lg', s.key === 'malayalam' && 'ml text-[20px] tracking-normal')}>{s.name}</span>
          <span className="mt-1.5 flex items-center gap-2.5 text-[11px] font-semibold text-white/75">
            <span className="inline-flex items-center gap-1">
              <FileText className="size-3.5" aria-hidden />
              {s.notes}
            </span>
            <span className="inline-flex items-center gap-1">
              <ListChecks className="size-3.5" aria-hidden />
              {staff || !s.taken ? s.quizzes : `${s.taken}/${s.quizzes}`}
            </span>
          </span>
          {progress !== null && (
            <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/20">
              <span className="block h-full rounded-full bg-surface" style={{ width: `${progress}%` }} />
            </span>
          )}
        </span>
      </Link>

      <div className="relative grid grid-cols-2 gap-1.5 p-2 pt-0">
        <Link href={`/subjects/${s.key}?tab=notes`} className="inline-flex h-9 items-center justify-center gap-1 rounded-xl bg-white/[0.16] text-[12px] font-bold ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-white/25" aria-label={`${s.name} notes`}>
          <FileText className="size-3.5" aria-hidden /> Notes
        </Link>
        <Link href={`/subjects/${s.key}?tab=quizzes`} className="inline-flex h-9 items-center justify-center gap-1 rounded-xl bg-surface text-[12px] font-bold transition hover:brightness-95" style={{ color: inkOf(look.hex) }} aria-label={`${s.name} quizzes`}>
          <ListChecks className="size-3.5" aria-hidden /> Quiz
        </Link>
      </div>
    </article>
  )
}

function SubjectIconGlyph({ icon }: { icon: string }) {
  const Icon = SUBJECT_ICONS[icon]
  return Icon ? <Icon className="size-6" /> : null
}

/** Every subject, grouped by area, with a search box and group filters. */
export function SubjectsBrowser({ subjects, staff }: { subjects: SubjectCard[]; staff: boolean }) {
  const [group, setGroup] = useState<SubjectGroup | 'All'>('All')
  const [q, setQ] = useState('')
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return subjects.filter((s) => (group === 'All' || s.group === group) && (!needle || s.name.toLowerCase().includes(needle) || s.group.toLowerCase().includes(needle)))
  }, [subjects, group, q])
  const groups = SUBJECT_GROUPS.filter((g) => shown.some((s) => s.group === g))

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="space-y-3">
        <label className="relative block sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <span className="sr-only">Search subjects</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search subjects" className="h-11 w-full rounded-full bg-surface pr-4 pl-10 text-sm shadow-[0_1px_3px_rgba(20,21,59,0.06)] ring-1 ring-[#e6e7ef] outline-none focus:ring-2 focus:ring-[#14153b]/25" />
        </label>
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Areas">
          {(['All', ...SUBJECT_GROUPS] as const).map((g) => (
            <button
              key={g}
              type="button"
              role="tab"
              aria-selected={g === group}
              onClick={() => setGroup(g)}
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition',
                g === group ? 'bg-night text-on-night' : 'bg-surface text-muted-foreground ring-1 ring-[#e6e7ef] hover:text-foreground',
              )}
            >
              {g !== 'All' && <span className={cn('size-2 rounded-full', GROUP_LOOK[g].solid)} aria-hidden />}
              {g}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-[22px] bg-surface p-8 text-center text-sm text-muted-foreground ring-1 ring-[#e6e7ef]">No subject matches “{q}”.</p>
      ) : (
        groups.map((g) => (
          <section key={g}>
            <h2 className="display mb-2.5 flex items-center gap-2 text-[17px] font-bold tracking-tight sm:text-lg">
              <span className={cn('h-4 w-1.5 rounded-full', GROUP_LOOK[g].solid)} aria-hidden />
              {g}
              <span className="text-sm font-semibold text-muted-foreground">{shown.filter((s) => s.group === g).length}</span>
            </h2>
            {/* One row of pillars per area: swipe sideways on a phone, wraps on a wide screen. */}
            <div className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pt-1 pb-3 [scrollbar-width:none] sm:mx-0 sm:gap-3 sm:px-0 lg:flex-wrap lg:overflow-visible [&::-webkit-scrollbar]:hidden">
              {shown
                .filter((s) => s.group === g)
                .map((s) => (
                  <Pillar key={s.key} s={s} index={subjects.filter((x) => x.group === g).findIndex((x) => x.key === s.key)} staff={staff} />
                ))}
            </div>
          </section>
        ))
      )}
    </div>
  )
}
