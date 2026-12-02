import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { Exam } from '@phosphor-icons/react/dist/ssr'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { StickerIcon } from '@/components/sticker-icon'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { listExams } from '@/modules/exam-papers/application/use-cases'
import { DateCard, ModuleHeader, card } from '@/components/app-shell/module-ui'
import { cn } from '@/lib/utils'

/** Previous year papers: every PSC exam that has papers. */
export default async function ExamsPage() {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'exam-paper:view')) return <NotInYourRole what="previous year papers" />
  const exams = await listExams(examPaperRepository, { canManage: false, appUserId: session.user?.id ?? null })
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <ModuleHeader href="/exams" eyebrow="Previous papers · PSC" title="Previous year papers" right={<DateCard date={new Date()} tone="coral" sub={`${exams.reduce((n, e) => n + e.papers, 0)} papers · ${exams.length} exams`} />} />
      <AgentNotes place="exams" label="Previous year papers" permission="exam-paper:view" />

      {exams.length === 0 ? (
        <div className={cn(card, 'p-6 text-center')}>
          <StickerIcon icon={Exam} tone="gold" className="mx-auto size-14" />
          <p className="mt-3 font-bold">No papers yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Your teachers will add them here.</p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {exams.map((e) => (
            <li key={e.id}>
              <Link href={`/exams/${encodeURIComponent(e.key)}`} className={cn(card, 'group flex items-center gap-3.5 p-4 transition hover:-translate-y-0.5')}>
                <StickerIcon icon={Exam} tone="red" className="size-12" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg font-extrabold tracking-tight">{e.name}</span>
                  <span className="block text-xs font-semibold text-muted-foreground">
                    {e.papers} {e.papers === 1 ? 'paper' : 'papers'} · {e.questions} questions
                  </span>
                </span>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f2b705] text-[#14153b] transition group-hover:translate-x-0.5">
                  <ArrowRight className="size-4" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

    </div>
  )
}
