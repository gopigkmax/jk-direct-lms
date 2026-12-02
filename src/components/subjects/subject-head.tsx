import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { SubjectDef } from '@/modules/subjects/domain/subjects'
import { GROUP_LOOK, SubjectIcon, SubjectWatermark } from './look'
import { GroupArt } from './group-art'

/** The back pill and the subject's illustrated header card, shared by its pages. */
export function SubjectHead({ subject, back, backLabel, title, children }: { subject: SubjectDef; back: string; backLabel: string; title?: string; children?: React.ReactNode }) {
  const look = GROUP_LOOK[subject.group]
  return (
    <>
      <Link href={back} className="mb-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-semibold text-muted-foreground shadow-[0_0_0_1px_#e6e8f0] hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> {backLabel}
      </Link>
      <section className={cn('relative overflow-hidden rounded-2xl bg-linear-to-br to-white p-4 shadow-[0_0_0_1px_#e6e8f0,0_10px_28px_-20px_rgba(20,21,59,0.35)] sm:p-6', look.wash)}>
        <GroupArt group={subject.group} className={cn('pointer-events-none absolute inset-y-0 right-0 h-full w-[80%] opacity-[0.32] sm:w-[60%]', look.text)} />
        <SubjectWatermark icon={subject.icon} className={cn('-right-6 -bottom-10 size-40 opacity-[0.1]', look.text)} />
        <div className="relative flex items-center gap-3.5 sm:gap-4">
          <SubjectIcon group={subject.group} icon={subject.icon} className="size-14 rounded-2xl sm:size-16" iconClassName="size-7 sm:size-8" />
          <div className="min-w-0 flex-1">
            <p className={cn('text-[11px] font-bold tracking-[0.16em] uppercase', look.text)}>{title ? subject.name : `Subjects · ${subject.group}`}</p>
            <h1 className={cn('mt-0.5 truncate text-[24px] leading-tight font-black tracking-[-0.03em] sm:text-[30px]', !title && subject.key === 'malayalam' && 'ml tracking-normal')}>{title ?? subject.name}</h1>
          </div>
        </div>
        {children && <div className="relative mt-4">{children}</div>}
      </section>
    </>
  )
}

/** Notes | Quizzes, as a segmented switch of links. */
export function SubjectTabs({ subjectKey, tab, counts }: { subjectKey: string; tab: 'notes' | 'quizzes'; counts: { notes: number; quizzes: number } }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-2xl bg-white/90 p-1 shadow-[0_0_0_1px_#e6e8f0] backdrop-blur sm:inline-grid sm:w-80" role="tablist">
      {(['notes', 'quizzes'] as const).map((t) => (
        <Link
          key={t}
          href={`/subjects/${subjectKey}?tab=${t}`}
          role="tab"
          aria-selected={t === tab}
          scroll={false}
          className={cn('inline-flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-bold transition', t === tab ? 'bg-[#16825d] text-white' : 'text-muted-foreground hover:text-foreground')}
        >
          {t === 'notes' ? 'Important notes' : 'Quizzes'}
          <span className={cn('rounded-full px-1.5 text-[11px]', t === tab ? 'bg-white/15' : 'bg-muted')}>{counts[t]}</span>
        </Link>
      ))}
    </div>
  )
}
