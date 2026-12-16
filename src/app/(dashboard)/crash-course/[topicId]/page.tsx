import { notFound } from 'next/navigation'
import { Hourglass, Lock } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { EmptyState, Window } from '@/components/app-shell/detail-ui'
import { ExamResult, ExamRunner, StartExam } from '@/components/tasks/task-exam'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'
import { getTopicExam, getTopicForStaff, mlOf } from '@/modules/crash-course/application/crash-course'
import { PreviewExam } from '@/components/crash-course/preview-exam'
import { CourseHeader } from '@/components/crash-course/course-header'
import { CrashCourseNotFoundError, askedCount, askedQuestions } from '@/modules/crash-course/domain/crash-course'
import { dateInIst } from '@/modules/tasks/domain/task'
import { cn } from '@/lib/utils'

/** One topic's exam: the same exam screen as the weekly exam, one attempt, then a short review. */
export default async function CrashTopicPage({ params }: { params: Promise<{ topicId: string }> }) {
  const session = await getAccessSession()
  if (!session) return <NotInYourRole what="the crash course" />
  const { topicId } = await params
  // The director tries the exam here without anything being saved; setting it up is on the topic list.
  if (sessionCan(session, 'task:manage')) {
    const staff = await getTopicForStaff(crashCourseRepository, topicId).catch((e: unknown) => {
      if (e instanceof CrashCourseNotFoundError) notFound()
      throw e
    })
    const asked = askedQuestions(staff.questions, staff.topic.questionLimit)
    return (
      <div className="mx-auto max-w-5xl">
        <CourseHeader back={{ href: '/crash-course', label: 'Back to topics' }} title={staff.topic.title} right={<span className="rounded-full bg-white/15 px-2.5 py-1">Preview</span>} />
        {asked.length === 0 ? <EmptyState className="bg-surface" art={
              <span className="flex size-12 items-center justify-center rounded-2xl bg-[#1e3a8a] text-white">
                <Hourglass className="size-6" aria-hidden />
              </span>
            } title="This topic has no questions yet" /> : <PreviewExam title={staff.topic.title} minutes={staff.topic.durationMinutes} questions={asked.map((x) => ({ id: x.id, text: x.text, options: x.options, correctIndex: x.correctIndex, explanation: x.explanation, ml: mlOf(x) }))} />}
      </div>
    )
  }
  const me = session.user?.id
  if (!me) return <NotInYourRole what="the crash course" />

  const now = new Date()
  const exam = await getTopicExam(crashCourseRepository, topicId, me, now, dateInIst(now)).catch((e: unknown) => {
    if (e instanceof CrashCourseNotFoundError) notFound()
    throw e
  })
  const { topic } = exam
  const count = askedCount(topic)
  const api = `/api/crash-course/topics/${topicId}/exam`
  return (
    <div className={cn('mx-auto', exam.state === 'ready' ? 'max-w-3xl' : 'max-w-5xl')}>
      <CourseHeader back={{ href: '/crash-course', label: 'Back to topics' }} title={topic.title} />

      {exam.state === 'running' && <ExamRunner compact endpoint={api} storageKey={`crash-course:${topicId}`} title={topic.title} questions={exam.questions} secondsLeft={exam.secondsLeft} />}
      {exam.state === 'done' && <ExamResult compact title={topic.title} result={exam.result} />}
      {exam.state === 'ready' && (
        <Window title="Ready?" hex="#1e3a8a">
          <StartExam endpoint={api} questionCount={count} minutes={topic.durationMinutes} />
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
