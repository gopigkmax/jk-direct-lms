import { notFound } from 'next/navigation'
import { Shuffle } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { QuizPlayer } from '@/components/subjects/quiz-player'
import { ACCENT, ExamHead } from '@/components/exam-papers/look'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { getMixedQuiz } from '@/modules/exam-papers/application/use-cases'
import { ExamPaperNotFoundError } from '@/modules/exam-papers/domain/exam-papers'

export const dynamic = 'force-dynamic'

/** A quiz of random questions from every published paper of the exam; a new set on each visit. */
export default async function MixedQuizPage({ params }: { params: Promise<{ key: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'exam-paper:view')) return <NotInYourRole what="previous year papers" />
  if (!session.user?.id) return <NotInYourRole what="previous year papers" />
  const key = decodeURIComponent((await params).key)
  const back = `/exams/${encodeURIComponent(key)}`
  let quiz
  try {
    quiz = await getMixedQuiz(examPaperRepository, key, session.user.id)
  } catch (e) {
    if (e instanceof ExamPaperNotFoundError) notFound()
    throw e
  }
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <ExamHead back={back} backLabel={quiz.exam.name} kicker={`${quiz.exam.name} · all years`} title="Mixed quiz">
        <a href={`${back}/mixed`} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-semibold ring-1 ring-[#ece6d6] hover:bg-muted">
          <Shuffle className="size-4" aria-hidden /> New set of questions
        </a>
      </ExamHead>
      <AgentNotes place="exam-mixed" id={key} label={`${quiz.exam.name} mixed quiz`} kindLabel="Mixed quiz" permission="exam-paper:view" />
      {quiz.questions.length === 0 ? (
        <p className="rounded-[22px] bg-white p-6 text-center text-sm text-muted-foreground ring-1 ring-[#ebe4d2]">No questions yet.</p>
      ) : (
        <QuizPlayer
          key={quiz.questions.map((q) => q.id).join()}
          endpoint={`/api/exams/${encodeURIComponent(key)}/attempts`}
          extraBody={{ questionIds: quiz.questions.map((q) => q.id) }}
          questions={quiz.questions}
          best={quiz.best}
          tries={quiz.tries}
          accent={ACCENT}
        />
      )}
    </div>
  )
}
