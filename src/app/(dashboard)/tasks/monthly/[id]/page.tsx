import { notFound, redirect } from 'next/navigation'
import { FileText, Hourglass, Lock } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { EmptyState, Window } from '@/components/app-shell/detail-ui'
import { ExamResult, ExamRunner, StartExam } from '@/components/tasks/task-exam'
import { CourseHeader } from '@/components/advanced-topics/course-header'
import { ACCENT } from '@/components/tasks/task-bits'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'
import { getMonthlyExam } from '@/modules/tasks/application/monthly-exam'
import { SUBJECT_NAME, monthLabel } from '@/modules/tasks/domain/monthly-exam'
import { TaskNotFoundError, shortDate } from '@/modules/tasks/domain/task'

/** Tasks → Take exam: a subject's monthly exam in the app's exam screen, and its notes. */
export default async function MonthlyExamPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notes?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'task:view')) return <NotInYourRole what="weekly tasks" />
  const { id } = await params
  // The marks fill the whole screen; the notes stay reachable from the card on Tasks.
  const { notes } = await searchParams
  // Staff set it up rather than sit it.
  if (sessionCan(session, 'task:manage')) {
    const found = await monthlyExamRepository.find(id)
    if (!found) notFound()
    redirect(`/tasks/monthly/manage/${found.subject}?month=${found.month}`)
  }
  const me = session.user?.id
  if (!me) return <NotInYourRole what="weekly tasks" />

  const exam = await getMonthlyExam(monthlyExamRepository, id, me, new Date()).catch((e: unknown) => {
    if (e instanceof TaskNotFoundError) notFound()
    throw e
  })
  const { subject, month, opensOn, closesOn, durationMinutes, questions } = exam.exam
  const materials = await monthlyExamRepository.listMaterials(id)
  const hex = ACCENT[subject].ring
  const title = `${SUBJECT_NAME[subject]} · ${monthLabel(month)}`
  const back = { href: '/tasks', label: 'Back to Tasks' }
  const api = `/api/monthly-exams/${id}/exam`

  return (
    <div>
      <CourseHeader
        back={back}
        title={title}
        sub={`${opensOn === closesOn ? shortDate(opensOn) : `${shortDate(opensOn)} – ${shortDate(closesOn)}`} · one attempt`}
        facts={[
          { label: 'Marks', value: questions },
          { label: 'Minutes', value: durationMinutes },
        ]}
      />
      <AgentNotes place="monthly-exam" id={id} label={title} kindLabel="Exam" permission="task:view" />

      {exam.state === 'running' ? (
        // The notes stay away while the exam is on.
        <ExamRunner compact back={back} endpoint={api} storageKey={`monthly-exam:${id}:${me}`} title={title} questions={exam.questions} secondsLeft={exam.secondsLeft} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4">
            {exam.state === 'done' && !notes && <ExamResult compact back={back} title={title} result={exam.result} />}
            {exam.state === 'ready' && (
              <Window title="Ready when you are" hex={hex}>
                {session.actor && <p className="mb-4 text-center text-sm font-bold">This uses {session.user?.name || session.user?.email}’s one attempt.</p>}
                <StartExam endpoint={api} questionCount={questions} minutes={durationMinutes} />
              </Window>
            )}
            {(exam.state === 'upcoming' || exam.state === 'missed' || exam.state === 'not_ready') && (
              <EmptyState
                className="bg-surface"
                art={
                  <span className="flex size-12 items-center justify-center rounded-2xl text-white" style={{ background: exam.state === 'missed' ? '#999fab' : hex }}>
                    {exam.state === 'missed' ? <Lock className="size-6" aria-hidden /> : <Hourglass className="size-6" aria-hidden />}
                  </span>
                }
                title={exam.state === 'upcoming' ? `Opens on ${shortDate(opensOn)}` : exam.state === 'missed' ? 'This exam has closed' : 'Questions coming soon'}
              />
            )}
          </div>
          <div className="min-w-0">
            <Window title="Notes" hex={hex} right={materials.length || undefined}>
              {materials.length === 0 ? (
                <p className="text-sm font-semibold text-muted-foreground">This month’s notes will show here.</p>
              ) : (
                <ul className="space-y-2">
                  {materials.map((m) => (
                    <li key={m.id}>
                      <a href={`/api/monthly-exams/materials/${m.id}`} target="_blank" rel="noopener" className="flex min-h-11 items-center gap-3 rounded-xl bg-[#f4f8f6] px-3 py-2.5 text-sm font-semibold">
                        <FileText className="size-5 shrink-0 text-[#1b3380]" aria-hidden />
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{m.title}</span>
                        <span className="text-xs font-bold text-[#1b3380]">Open</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </Window>
          </div>
        </div>
      )}
    </div>
  )
}
