import Link from 'next/link'
import { BackBar } from '@/components/smart-topics/back-bar'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { ExamRunner } from '@/components/smart-topics/exam-runner'
import { ExamResultView } from '@/components/smart-topics/exam-result'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getExamForTaking, getExamResult, type ExamResult, type TakeableExam } from '@/modules/mentorship/application/use-cases'
import { MentorshipConflictError, MentorshipNotFoundError, MentorshipValidationError } from '@/modules/mentorship/domain/programme'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="sticker tape mx-auto mt-6 max-w-md p-8 text-center">
      <h1 className="text-xl font-bold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      <Link href="/smart-topics" className="pill-btn mt-5 justify-center">Back to Smart Topics</Link>
    </div>
  )
}

/** Taken → the result with mistakes. Open → the exam. Otherwise → why not. */
export default async function ExamPage({ params }: { params: Promise<{ examId: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'smart-topic:view')) return <NotInYourRole what="Smart Topics" />
  if (!session.user) return <NotInYourRole what="exams (you need a student account)" />
  const { examId } = await params
  const today = todayInAppZone()

  const back = <BackBar href="/smart-topics" label="Smart Topics" />

  let result: ExamResult | null = null
  try {
    result = await getExamResult(programmeRepository, session.user.id, examId, today)
  } catch (err) {
    if (!(err instanceof MentorshipNotFoundError)) throw err // not taken yet: show the exam
  }
  if (result) {
    return (
      <div className="mx-auto max-w-2xl">
        {back}
        <div className="mt-3">
          <ExamResultView result={result} />
        </div>
      </div>
    )
  }

  let exam: TakeableExam | null = null
  let problem = ''
  try {
    exam = await getExamForTaking(programmeRepository, session.user.id, examId, today)
  } catch (err) {
    if (err instanceof MentorshipValidationError || err instanceof MentorshipConflictError || err instanceof MentorshipNotFoundError) problem = err.message
    else throw err
  }
  if (!exam) return <Message title="This exam isn't available" body={`${problem}.`} />
  return (
    <div className="mx-auto max-w-5xl">
      {back}
      <header className="mt-3 mb-5">
        <span className="eyebrow">Exam</span>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{exam.slot.title}</h1>
      </header>
      <ExamRunner examId={exam.examId} title={exam.slot.title} questions={exam.questions} daysLeft={exam.daysLeft} secondsLeft={exam.secondsLeft} />
    </div>
  )
}
