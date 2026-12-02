import Link from 'next/link'
import { cn } from '@/lib/utils'
import type { SubjectDef } from '@/modules/subjects/domain/subjects'
import { DetailHero } from '@/components/app-shell/detail-ui'
import { GROUP_LOOK, SubjectIcon, SubjectWatermark } from './look'
import { GroupArt } from './group-art'

/** The subject's hero (the detail standard) with its area's illustration, shared by its pages. */
export function SubjectHead({
  subject,
  back,
  backLabel,
  title,
  sub,
  right,
  chips,
  children,
}: {
  subject: SubjectDef
  back: string
  backLabel: string
  title?: string
  sub?: React.ReactNode
  right?: React.ReactNode
  chips?: React.ReactNode
  children?: React.ReactNode
}) {
  const look = GROUP_LOOK[subject.group]
  return (
    <DetailHero
      back={{ href: back, label: backLabel }}
      hex={look.hex}
      art={<SubjectIcon group={subject.group} icon={subject.icon} className="size-14 rounded-2xl sm:size-16" iconClassName="size-7 sm:size-8" />}
      eyebrow={title ? subject.name : `Subjects · ${subject.group}`}
      title={<span className={cn(!title && subject.key === 'malayalam' && 'ml tracking-normal')}>{title ?? subject.name}</span>}
      sub={sub}
      right={right}
      chips={chips}
      backdrop={
        <>
          <GroupArt group={subject.group} className={cn('pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-[80%] opacity-[0.28] sm:w-[60%]', look.text)} />
          <SubjectWatermark icon={subject.icon} className={cn('-right-6 -bottom-10 -z-10 size-40 opacity-[0.08]', look.text)} />
        </>
      }
    >
      {children}
    </DetailHero>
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
