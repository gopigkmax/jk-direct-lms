import { notFound, redirect } from 'next/navigation'
import { GraduationCap, Hourglass, Lock } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { DetailHero, EmptyState, HeroChip, Window } from '@/components/app-shell/detail-ui'
import { ExamResult, ExamRunner, StartExam } from '@/components/tasks/task-exam'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'
import { getTopicExam } from '@/modules/crash-course/application/crash-course'
import { CrashCourseNotFoundError } from '@/modules/crash-course/domain/crash-course'
import { dateInIst } from '@/modules/tasks/domain/task'

/** One topic's exam: the same exam screen as the weekly exam, one attempt, then a short review. */
export default async function CrashTopicPage({ params }: { params: Promise<{ topicId: string }> }) {
  const session = await getAccessSession()
  if (!session) return <NotInYourRole what="the crash course" />
  const { topicId } = await params
  // The director sets the exam up on the topic list rather than sitting it.
  if (sessionCan(session, 'task:manage')) redirect('/crash-course')
  const me = session.user?.id
  if (!me) return <NotInYourRole what="the crash course" />

  const now = new Date()
  const exam = await getTopicExam(crashCourseRepository, topicId, me, now, dateInIst(now)).catch((e: unknown) => {
    if (e instanceof CrashCourseNotFoundError) notFound()
    throw e
  })
  const { topic } = exam
  const api = `/api/crash-course/topics/${topicId}/exam`
  const art = (
    <span className="flex size-12 items-center justify-center rounded-xl bg-[#f2b705] text-[#0a1a3f]">
      <GraduationCap className="size-7" aria-hidden />
    </span>
  )

  return (
    <div className="mx-auto max-w-3xl">
      <DetailHero
        back={{ href: '/crash-course', label: 'Topics' }}
        hex="#1e3a8a"
        art={art}
        eyebrow="Crash course"
        title={topic.title}
        chips={
          <>
            <HeroChip>{topic.questions} questions</HeroChip>
            <HeroChip>{topic.durationMinutes} minutes</HeroChip>
          </>
        }
      />

      {exam.state === 'running' && <ExamRunner compact endpoint={api} storageKey={`crash-course:${topicId}`} title={topic.title} questions={exam.questions} secondsLeft={exam.secondsLeft} />}
      {exam.state === 'done' && <ExamResult compact result={exam.result} />}
      {exam.state === 'ready' && (
        <Window title="Ready when you are" hex="#1e3a8a">
          <StartExam endpoint={api} questionCount={topic.questions} minutes={topic.durationMinutes} />
        </Window>
      )}
      {(exam.state === 'closed' || exam.state === 'not_ready') && (
        <EmptyState
          className="bg-surface"
          art={
            <span className="flex size-12 items-center justify-center rounded-2xl text-white" style={{ background: exam.state === 'closed' ? '#999fab' : '#1e3a8a' }}>
              {exam.state === 'closed' ? <Lock className="size-6" aria-hidden /> : <Hourglass className="size-6" aria-hidden />}
            </span>
          }
          title={exam.state === 'closed' ? 'The crash course is closed' : 'Questions coming soon'}
        />
      )}
    </div>
  )
}
