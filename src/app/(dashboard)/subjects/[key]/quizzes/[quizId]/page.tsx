import { ListChecks, Lock, Sparkles, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { Board, Figure, card } from '@/components/app-shell/module-ui'
import { HeroChip, MiniBars, RingCard, SideBlock, Steps, Window } from '@/components/app-shell/detail-ui'
import { SubjectHead } from '@/components/subjects/subject-head'
import { QuizControls } from '@/components/subjects/subject-forms'
import { QuizPlayer } from '@/components/subjects/quiz-player'
import { GROUP_LOOK } from '@/components/subjects/look'
import { EditQuestionButton } from '@/components/exam-papers/question-editor'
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
    const explained = questions.filter((q) => q.explanation).length
    const side = (
      <>
        <SideBlock title="How it is going">
          <div className="grid grid-cols-3 gap-1.5">
            <Figure value={stats.students} label="Students" tone="blue" />
            <Figure value={stats.attempts} label="Attempts" tone="violet" />
            <Figure value={stats.avgBest !== null ? `${stats.avgBest}%` : '—'} label="Avg best" tone="green" />
          </div>
        </SideBlock>
        <SideBlock title="Before publishing">
          <Steps
            hex={look.hex}
            steps={[
              { label: 'Add questions', sub: questions.length ? `${questions.length} added` : 'At least a few', state: questions.length ? 'done' : 'now' },
              { label: 'Explain the answers', sub: `${explained} of ${questions.length} explained`, state: questions.length && explained === questions.length ? 'done' : questions.length ? 'now' : 'todo' },
              { label: 'Publish', sub: quiz.published ? 'Students can take it' : 'Students see it once live', state: quiz.published ? 'done' : 'todo' },
            ]}
          />
        </SideBlock>
      </>
    )
    return (
      <div>
        <SubjectHead
          subject={subject}
          back={back}
          backLabel={subject.name}
          title={quiz.title}
          right={<div className="rounded-3xl bg-surface p-2"><QuizControls quizId={quiz.id} published={quiz.published} backHref={back} /></div>}
          chips={
            <>
              <HeroChip tone={quiz.published ? 'live' : 'draft'}>{quiz.published ? 'Live' : 'Draft'}</HeroChip>
              <HeroChip icon={ListChecks}>{questions.length} questions</HeroChip>
              <HeroChip icon={Users}>
                {stats.students} students{stats.avgBest !== null && ` · avg ${stats.avgBest}%`}
              </HeroChip>
              {quiz.generated && <HeroChip icon={Sparkles}>Written by AI</HeroChip>}
            </>
          }
        />
        <Board side={side}>
          {quiz.generated && !quiz.published && (
            <div className="flex items-start gap-3 rounded-2xl bg-lilac p-4 text-fg">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#f2b705] text-[#14153b]">
                <Sparkles className="size-4" aria-hidden />
              </span>
              <p className="text-sm">
                <span className="font-bold">AI draft.</span> Check each answer and explanation against the notes, delete anything wrong, then publish.
              </p>
            </div>
          )}
          <Window title="Questions" hex={look.hex} right={questions.length}>
            {questions.length > 0 && (
              <ol className="mb-4 divide-y divide-[#EEF0F5] overflow-hidden rounded-xl ring-1 ring-[#EEF0F5]">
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
                    {!locked && <span className="flex shrink-0"><EditQuestionButton question={{ id: q.id, text: q.text, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation }} endpoint={`/api/subjects/quizzes/${quiz.id}/questions`} /><DeleteQuestionButton questionId={q.id} endpoint={`/api/subjects/quizzes/${quiz.id}/questions`} /></span>}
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
          </Window>
        </Board>
      </div>
    )
  }

  if (!session.user?.id) return <NotInYourRole what="subjects" />
  const { subject, quiz, questions, tries, best } = await getQuizToTake(subjectRepository, key, quizId, session.user.id)
  const look = GROUP_LOOK[subject.group]
  const recent = tries.slice(0, 8).reverse() // newest first from the repo; oldest → newest for the bars
  return (
    <div className="mx-auto max-w-3xl">
      <SubjectHead
        subject={subject}
        back={back}
        backLabel={subject.name}
        title={quiz.title}
        right={best !== null ? <RingCard hex={look.hex} fraction={best / 100} center={`${best}%`} title="Your best" sub={`${tries.length} ${tries.length === 1 ? 'try' : 'tries'}`} /> : undefined}
        chips={
          <>
            <HeroChip icon={ListChecks}>{questions.length} questions</HeroChip>
            <HeroChip>Take it as often as you like</HeroChip>
            {quiz.kind === 'practice' && <HeroChip icon={Sparkles}>AI practice · not checked by staff</HeroChip>}
            {quiz.kind === 'practice' && <DeletePracticeQuiz quizId={quiz.id} backHref={back} />}
          </>
        }
      />
      <div className="space-y-4">
        <QuizPlayer endpoint={`/api/subjects/${key}/quizzes/${quiz.id}/attempts`} questions={questions} best={best} tries={tries.length} accent={look.solid} />
        {recent.length > 1 && (
          <section className={cn(card, 'p-4 sm:p-5')}>
            <SideBlock title="Your tries" right={`last ${recent.length}`}>
              <MiniBars hex={look.hex} values={recent.map((t) => t.pct)} labels={recent.map((t) => `${t.pct}%`)} highlight={recent.length - 1} ariaLabel="Your scores on this quiz, oldest first" />
            </SideBlock>
          </section>
        )}
      </div>
    </div>
  )
}
