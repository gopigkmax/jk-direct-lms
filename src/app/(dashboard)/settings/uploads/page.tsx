import Link from 'next/link'
import { ArrowRight, CalendarDays } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { ModuleHeader, SectionTitle, TONE, card } from '@/components/app-shell/module-ui'
import { MonthlyExamForm } from '@/components/current-affairs/staff-forms'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'
import { monthLabel, monthOf } from '@/modules/tasks/domain/monthly-exam'
import { dateInIst, shortDate } from '@/modules/tasks/domain/task'
import { cn } from '@/lib/utils'

/** Settings → Uploads: what staff put in for the class. Today: each month's current affairs notes and exam. */
export default async function UploadsPage() {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'task:manage')) return <NotInYourRole what="uploads" />
  const months = await monthlyExamRepository.list()
  const thisMonth = monthOf(dateInIst(new Date()))

  return (
    <div>
      <ModuleHeader href="/settings" title="Uploads" back={{ href: '/settings', label: 'Settings' }} />
      <AgentNotes place="uploads" label="Uploads" permission="task:manage" />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="min-w-0">
          <SectionTitle title="Current affairs" right={`${months.length} ${months.length === 1 ? 'month' : 'months'}`} />
          {months.length === 0 ? (
            <p className={cn(card, 'p-5 text-sm font-semibold text-muted-foreground')}>Add a month to upload its notes and set its exam.</p>
          ) : (
            <ul className="grid gap-3">
              {months.map((m) => (
                <li key={m.id}>
                  <Link href={`/settings/uploads/${m.id}`} className={cn(card, 'group flex items-center gap-3.5 p-4 transition hover:-translate-y-0.5')}>
                    <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', TONE.blue.tile)}>
                      <CalendarDays className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold">{monthLabel(m.month)}</span>
                      <span className="block text-xs text-muted-foreground">
                        Exam {shortDate(m.opensOn)} · {m.questions} {m.questions === 1 ? 'question' : 'questions'} · {m.materials} {m.materials === 1 ? 'file' : 'files'}
                        {m.attempts > 0 && ` · ${m.attempts} sat`}
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="min-w-0">
          <SectionTitle title="Add a month" />
          <div className={cn(card, 'p-4 sm:p-5')}>
            <MonthlyExamForm month={months.some((m) => m.month === thisMonth) ? '' : thisMonth} />
          </div>
        </section>
      </div>
    </div>
  )
}
