import { notFound } from 'next/navigation'
import { BackBar } from '@/components/smart-topics/back-bar'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { QuestionForm } from '@/components/smart-topics/manage-forms'
import { ExamFromBank } from '@/components/smart-topics/exam-from-bank'
import { QuestionReview } from '@/components/smart-topics/question-review'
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
      <p className="mb-5 text-sm font-semibold text-fg-2">
        <b className="text-fg">{questions.length}/{examQuestionTarget(slot.kind)}</b> questions · covers days {slot.coversFrom}–{slot.coversTo} · opens day {slot.dayNumber} for {slot.windowDays} days
        {slot.minutes ? ` · ${slot.minutes} min` : ''} · +1 right, −⅓ wrong
      </p>

      <div className="mb-6 space-y-3">
        <ExamFromBank endpoint={`/api/smart-topics/programmes/${id}/exams/${examId}/from-bank`} covers={`days ${slot.coversFrom}–${slot.coversTo}`} weighted={slot.kind !== 'window'} />
        <QuestionPaperImport endpoint={`/api/smart-topics/programmes/${id}/exams/${examId}/question-paper`} />
        <QuestionForm examId={examId} />
      </div>

      {/* Both languages of every question, to check, correct and approve. */}
      <QuestionReview key={questions.length} programmeId={id} scope={{ kind: 'exam', examId }} />
    </div>
  )
}
