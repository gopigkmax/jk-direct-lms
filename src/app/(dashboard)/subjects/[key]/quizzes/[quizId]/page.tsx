import { Lock, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { SubjectHead } from '@/components/subjects/subject-head'
import { QuizControls } from '@/components/subjects/subject-forms'
import { QuizPlayer } from '@/components/subjects/quiz-player'
import { GROUP_LOOK } from '@/components/subjects/look'
import { DeleteQuestionButton, QuestionForm } from '@/components/tasks/staff-forms'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { getQuizToEdit, getQuizToTake, quizMode } from '@/modules/subjects/application/use-cases'
import { DeletePracticeQuiz } from '@/components/subjects/quiz-generate'

/** A quiz: students take it (as often as they like); staff write its questions and publish it. */
export default async function QuizPage({ params }: { params: Promise<{ key: string; quizId: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'subject:view')) return <NotInYourRole what="subjects" />
  const { key, quizId } = await params
  const back = `/subjects/${key}?tab=quizzes`

  const who = { canManage: sessionCan(session, 'subject:manage'), appUserId: session.user?.id ?? null }
  if ((await quizMode(subjectRepository, key, quizId, who)) === 'edit') {
    const { subject, quiz, questions, stats } = await getQuizToEdit(subjectRepository, key, quizId)
    const look = GROUP_LOOK[subject.group]
    const locked = stats.attempts > 0
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <SubjectHead subject={subject} back={back} backLabel={subject.name} title={quiz.title}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', quiz.published ? 'bg-emerald-100 text-emerald-800' : 'bg-[#f2b705]/30 text-[#6b4f00]')}>{quiz.published ? 'Live' : 'Draft'}</span>
              <span className="rounded-full bg-white/80 px-2.5 py-1 text-xs font-bold ring-1 ring-[#ece6d6]">{questions.length} questions</span>
              <span className="rounded-full bg-white/80 px-2.5 py-1 text-xs font-bold ring-1 ring-[#ece6d6]">
                {stats.students} students{stats.avgBest !== null && ` · avg ${stats.avgBest}%`}
              </span>
            </div>
            <QuizControls quizId={quiz.id} published={quiz.published} backHref={back} />
          </div>
        </SubjectHead>

        {quiz.generated && !quiz.published && (
          <div className="flex items-start gap-3 rounded-[20px] bg-[#14153b] p-4 text-white">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#f2b705] text-[#14153b]">
              <Sparkles className="size-4" aria-hidden />
            </span>
            <p className="text-sm">
              <span className="font-bold">AI draft.</span> Check each answer and explanation against the notes, delete anything wrong, then publish.
            </p>
          </div>
        )}
        <section className="rounded-[22px] bg-white p-4 ring-1 ring-[#ece6d6] sm:p-5">
          {questions.length > 0 && (
            <ol className="mb-4 divide-y divide-border overflow-hidden rounded-xl border border-border">
              {questions.map((q, i) => (
                <li key={q.id} className="flex items-start gap-3 p-3">
                  <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-bold text-white', look.solid)}>{i + 1}</span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">{q.text}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Answer: <span className="font-semibold text-emerald-700">{q.options[q.correctIndex]}</span>
                    </p>
                    {q.explanation && <p className="mt-0.5 text-xs text-muted-foreground">{q.explanation}</p>}
                  </div>
                  {!locked && <DeleteQuestionButton questionId={q.id} endpoint={`/api/subjects/quizzes/${quiz.id}/questions`} />}
                </li>
              ))}
            </ol>
          )}
          {locked ? (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Lock className="size-3.5" aria-hidden /> Locked: students have taken this quiz.
            </p>
          ) : (
            <details className="rounded-xl border border-dashed border-border" open={questions.length === 0}>
              <summary className="cursor-pointer list-none p-3 text-sm font-semibold text-[#2757b8] [&::-webkit-details-marker]:hidden">+ Add a question</summary>
              <div className="p-3 pt-0">
                <QuestionForm endpoint={`/api/subjects/quizzes/${quiz.id}/questions`} />
              </div>
            </details>
          )}
        </section>
      </div>
    )
  }

  if (!session.user?.id) return <NotInYourRole what="subjects" />
  const { subject, quiz, questions, tries, best } = await getQuizToTake(subjectRepository, key, quizId, session.user.id)
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <SubjectHead subject={subject} back={back} backLabel={subject.name} title={quiz.title}>
        {quiz.kind === 'practice' && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#14153b] px-2.5 py-1 text-xs font-bold text-white">
              <Sparkles className="size-3.5 text-[#f2b705]" aria-hidden /> AI practice · not checked by staff
            </span>
            <DeletePracticeQuiz quizId={quiz.id} backHref={back} />
          </div>
        )}
      </SubjectHead>
      <QuizPlayer endpoint={`/api/subjects/${key}/quizzes/${quiz.id}/attempts`} questions={questions} best={best} tries={tries.length} accent={GROUP_LOOK[subject.group].solid} />
    </div>
  )
}
