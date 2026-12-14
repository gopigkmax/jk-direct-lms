import { notFound } from 'next/navigation'
import { FileText, Lock } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { ModuleHeader, SectionTitle, card } from '@/components/app-shell/module-ui'
import { MaterialUploader, MonthlyExamForm, RemoveButton } from '@/components/current-affairs/staff-forms'
import { DeleteQuestionButton, QuestionForm } from '@/components/tasks/staff-forms'
import { QuestionPaperImport } from '@/components/exam-papers/question-paper-import'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'
import { getStaffMonthlyExam } from '@/modules/tasks/application/monthly-exam'
import { monthLabel } from '@/modules/tasks/domain/monthly-exam'
import { TaskNotFoundError } from '@/modules/tasks/domain/task'
import { cn } from '@/lib/utils'

/** Settings → Uploads → one month: the exam date, the notes students read, the questions and who has sat it. */
export default async function UploadMonthPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'task:manage')) return <NotInYourRole what="uploads" />
  const { id } = await params
  const data = await getStaffMonthlyExam(monthlyExamRepository, id).catch((e: unknown) => {
    if (e instanceof TaskNotFoundError) notFound()
    throw e
  })
  const { exam, materials, questions, results } = data
  const locked = exam.starts > 0
  const title = monthLabel(exam.month)
  const base = `/api/current-affairs/${exam.id}`

  return (
    <div>
      <ModuleHeader
        href="/settings"
        title={title}
        eyebrow="Current affairs"
        back={{ href: '/settings/uploads', label: 'Uploads' }}
        right={!locked && <RemoveButton url={base} what={`the ${title} exam and its files`} after="/settings/uploads" />}
      />
      <AgentNotes place="upload-month" id={exam.id} label={`Current affairs · ${title}`} kindLabel="Month" permission="task:manage" />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="min-w-0 space-y-6">
          <section>
            <SectionTitle title="Exam" />
            <div className={cn(card, 'p-4 sm:p-5')}>
              <MonthlyExamForm key={exam.id} month={exam.month} initial={exam} />
            </div>
          </section>

          <section>
            <SectionTitle title="Notes and materials" right={`${materials.length}`} />
            <div className={cn(card, 'space-y-3 p-4 sm:p-5')}>
              {materials.length > 0 && (
                <ul className="divide-y divide-border">
                  {materials.map((m) => (
                    <li key={m.id} className="flex items-center gap-2">
                      <a href={`/api/current-affairs/materials/${m.id}`} target="_blank" rel="noopener" className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-sm font-semibold hover:underline">
                        <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                        <span className="truncate">{m.title}</span>
                      </a>
                      <RemoveButton url={`/api/current-affairs/materials/${m.id}`} what={`“${m.title}”`} />
                    </li>
                  ))}
                </ul>
              )}
              <MaterialUploader examId={exam.id} />
            </div>
          </section>

          {results.length > 0 && (
            <section>
              <SectionTitle title="Who has sat it" right={`${results.length}`} />
              <ul className={cn(card, 'divide-y divide-border px-4')}>
                {results.map((r) => (
                  <li key={r.appUserId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0 truncate font-semibold">{r.name}</span>
                    <span className="shrink-0 font-bold tabular-nums">
                      {r.score}/{r.total}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <section className="min-w-0">
          <SectionTitle title="Exam questions" right={`${questions.length}`} />
          <div className={cn(card, 'space-y-3 p-4 sm:p-5')}>
            {locked ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Lock className="size-3.5 shrink-0" aria-hidden /> Locked: students have started this exam.
              </p>
            ) : (
              <>
                <QuestionPaperImport endpoint={`${base}/question-paper`} />
                <details className="rounded-xl border border-dashed border-border">
                  <summary className="cursor-pointer list-none p-3 text-sm font-semibold text-[#0b7a55] [&::-webkit-details-marker]:hidden">+ Add a question by hand</summary>
                  <div className="p-3 pt-0">
                    <QuestionForm endpoint={`${base}/questions`} />
                  </div>
                </details>
              </>
            )}
            {questions.length > 0 && (
              <ol className="divide-y divide-border">
                {questions.map((q, i) => (
                  <li key={q.id} className="flex items-start gap-3 py-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-night text-xs font-bold text-on-night">{i + 1}</span>
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-medium [overflow-wrap:anywhere]">{q.text}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Answer: <span className="font-semibold text-emerald-700">{q.options[q.correctIndex]}</span>
                      </p>
                    </div>
                    {!locked && <DeleteQuestionButton questionId={q.id} endpoint={`${base}/questions`} />}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
