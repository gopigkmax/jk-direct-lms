import { notFound } from 'next/navigation'
import { Check } from 'lucide-react'
import { BackBar } from '@/components/smart-topics/back-bar'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { QuestionForm } from '@/components/smart-topics/manage-forms'
import { QuestionPaperImport } from '@/components/exam-papers/question-paper-import'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { examQuestionTarget, slotForDay } from '@/modules/mentorship/domain/schedule'

/** An exam's questions. Back goes where the director came from: Configure's Exams tab (`?from=configure`), or else the Smart Topics board. */
export default async function EditExamPage({ params, searchParams }: { params: Promise<{ id: string; examId: string }>; searchParams: Promise<{ from?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'smart-topic:manage')) return <NotInYourRole what="managing Smart Topics" />
  const { id, examId } = await params
  const fromConfigure = (await searchParams).from === 'configure'
  const exam = await programmeRepository.findExam(examId)
  if (!exam || exam.programmeId !== id) notFound()
  const slot = slotForDay(exam.dayNumber)
  if (!slot) notFound()
  const questions = await programmeRepository.listQuestions(examId)

  return (
    <div className="mx-auto max-w-2xl">
      <BackBar href={fromConfigure ? `/smart-topics/${id}/configure?tab=exams` : `/smart-topics?p=${id}`} label={fromConfigure ? 'Exams' : 'Smart Topics'} />
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{slot.title}</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Opens on day {slot.dayNumber} and stays open {slot.windowDays} days. Covers days {slot.coversFrom} to {slot.coversTo}. {questions.length} of {examQuestionTarget(slot.kind)} questions
        {slot.minutes ? ` · ${slot.minutes} minutes` : ''} · +1 right, −⅓ wrong. The Question bank tab fills this exam.
      </p>

      <div className="mb-6 space-y-3">
        <QuestionPaperImport endpoint={`/api/smart-topics/programmes/${id}/exams/${examId}/question-paper`} />
        <QuestionForm examId={examId} />
      </div>

      <ol className="space-y-3">
        {questions.map((q, i) => (
          <li key={q.id} className="sticker-flat p-4">
            <p className="font-semibold">
              <span className="mr-2 text-[#2757b8]">Q{i + 1}.</span>
              {q.text}
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {q.options.map((o, oi) => (
                <li key={oi} className={cn('flex items-center gap-2 rounded-lg px-2 py-1', oi === q.correctIndex && 'bg-emerald-50 font-medium text-emerald-950')}>
                  {oi === q.correctIndex ? <Check className="size-4" aria-label="Correct" /> : <span className="size-4" />}
                  {o}
                </li>
              ))}
            </ul>
            {q.explanation && <p className="mt-2 text-xs text-muted-foreground">Why: {q.explanation}</p>}
          </li>
        ))}
      </ol>
    </div>
  )
}
