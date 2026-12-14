import { notFound } from 'next/navigation'
import { Shuffle } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { EmptyState, RingCard } from '@/components/app-shell/detail-ui'
import { PaperExam } from '@/components/exam-papers/paper-exam'
import { Chip, EXAM_HEX, ExamHead } from '@/components/exam-papers/look'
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
    <div className="mx-auto max-w-5xl">
      <ExamHead
        back={back}
        backLabel={quiz.exam.name}
        kicker={`${quiz.exam.name} · all years`}
        title="Mixed quiz"
        right={quiz.best !== null ? <RingCard hex={EXAM_HEX} fraction={quiz.best / 100} center={`${quiz.best}%`} title="Your best" sub={`${quiz.tries} ${quiz.tries === 1 ? 'try' : 'tries'}`} /> : undefined}
        chips={
          <>
            <Chip>{quiz.questions.length} random questions</Chip>
            <Chip>From every year</Chip>
            <a href={`${back}/mixed`} className="inline-flex h-7 items-center gap-1.5 rounded-full bg-night px-3 text-xs font-bold text-on-night hover:opacity-90">
              <Shuffle className="size-3.5" aria-hidden /> New set
            </a>
          </>
        }
      />
      <AgentNotes place="exam-mixed" id={key} label={`${quiz.exam.name} mixed quiz`} kindLabel="Mixed quiz" permission="exam-paper:view" />
      {quiz.questions.length === 0 ? (
        <EmptyState art={<Shuffle className="size-8 text-[#d23c66]" aria-hidden />} title="No questions yet" className="bg-surface" />
      ) : (
        <PaperExam
          key={quiz.questions.map((q) => q.id).join()}
          endpoint={`/api/exams/${encodeURIComponent(key)}/attempts`}
          extraBody={{ questionIds: quiz.questions.map((q) => q.id) }}
          title={`${quiz.exam.name} mixed`}
          storageKey={`paper-exam:mixed:${quiz.questions.map((q) => q.id).join()}`}
          questions={quiz.questions}
          best={quiz.best}
          tries={quiz.tries}
        />
      )}
    </div>
  )
}
