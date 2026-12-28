import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Hourglass, Lock } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { EmptyState } from '@/components/app-shell/detail-ui'
import { StartExam } from '@/components/tasks/task-exam'
import { ExamReview } from '@/components/advanced-topics/review'
import { AdvancedExam, PracticeExam } from '@/components/advanced-topics/exam'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'
import { getPracticeExam, getTopicExam, getTopicForStaff, mlOf } from '@/modules/advanced-topics/application/advanced-topics'
import { PreviewExam } from '@/components/advanced-topics/preview-exam'
import { TopicManager } from '@/components/advanced-topics/topic-manager'
import { Banner, btnGhost } from '@/components/porcelain/ui'
import { WaitingBanner } from '@/components/advanced-topics/course-view'
import { CourseHeader } from '@/components/advanced-topics/course-header'
import { ADVANCED_TOPICS_NAME, AdvancedTopicsNotFoundError, askedCount, askedQuestions, filesOf } from '@/modules/advanced-topics/domain/advanced-topics'
import { cn } from '@/lib/utils'

/** One topic. Students: the exam (one counted attempt, then the review and practice reattempts). The director: its setup, and a try. */
export default async function AdvancedTopicPage({ params, searchParams }: { params: Promise<{ topicId: string }>; searchParams: Promise<{ reattempt?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'advanced-topic:view')) return <NotInYourRole what="Advanced Topics" />
  const { topicId } = await params
  // The director tries the exam here without anything being saved; setting it up is on the topic list.
  if (sessionCan(session, 'advanced-topic:manage')) {
    const staff = await getTopicForStaff(advancedTopicsRepository, topicId).catch((e: unknown) => {
      if (e instanceof AdvancedTopicsNotFoundError) notFound()
      throw e
    })
    const t = staff.topic
    const asked = askedQuestions(staff.questions, t.questionLimit)
    const stats = [
      { label: 'Questions in exam', value: asked.length },
      { label: 'Minutes', value: t.durationMinutes },
      { label: 'Students done', value: t.attempts },
    ]
    return (
      <div className="space-y-3">
        <CourseHeader back={{ href: '/advanced-topics', label: 'Back to topics' }} title={t.title} facts={stats} />
        <dl className="grid grid-cols-3 gap-2 sm:gap-3 lg:hidden">
          {stats.map((x) => (
            <div key={x.label} className="rounded-3xl bg-surface p-3 text-center shadow-soft sm:p-4">
              <dd className="text-3xl leading-none font-extrabold tabular-nums">{x.value}</dd>
              <dt className="mt-1 text-xs font-bold text-muted-foreground">{x.label}</dt>
            </div>
          ))}
        </dl>
        <TopicManager
          key={t.id}
          preview={asked.length > 0 && <PreviewExam title={t.title} minutes={t.durationMinutes} questions={asked.map((x) => ({ id: x.id, text: x.text, options: x.options, correctIndex: x.correctIndex, explanation: x.explanation, ml: mlOf(x) }))} />}
          topic={t}
          files={filesOf(staff.questions)}
          locked={t.starts > 0}
          questions={staff.questions.map((x) => ({ id: x.id, text: x.text, options: x.options, correctIndex: x.correctIndex, explanation: x.explanation, checkAnswer: x.checkAnswer, mlNote: x.mlNote }))}
        />
      </div>
    )
  }
  const me = session.user?.id
  if (!me) return <NotInYourRole what="Advanced Topics" />

  // Writing it again after handing it in: practice only, so it is safe while viewing as them too.
  if ((await searchParams).reattempt) {
    const practice = await getPracticeExam(advancedTopicsRepository, topicId, me).catch((e: unknown) => {
      if (e instanceof AdvancedTopicsNotFoundError) notFound()
      throw e
    })
    if (practice) return <PracticeExam topicId={topicId} storageKey={`advanced-practice:${topicId}:${me}`} title={practice.topic.title} questions={practice.questions} minutes={practice.topic.durationMinutes} />
  }
  const exam = await getTopicExam(advancedTopicsRepository, topicId, me).catch((e: unknown) => {
    if (e instanceof AdvancedTopicsNotFoundError) notFound()
    throw e
  })
  const { topic } = exam
  const count = askedCount(topic)
  const api = `/api/advanced-topics/topics/${topicId}/exam`
  const open = exam.state === 'ready' || exam.state === 'running'
  // Viewing as a role alone: there is no student to sit it for.
  const viewing = open && !!session.viewingAsRole
  const waiting = exam.state === 'closed' || exam.state === 'not_ready'
  const ready = !viewing && exam.state === 'ready'
  return (
    <div>
      <div className={cn((ready || waiting) && 'lg:hidden')}>
        <CourseHeader back={{ href: '/advanced-topics', label: 'Back to topics' }} title={topic.title} />
      </div>

      {viewing && (
        <div className="rounded-3xl bg-surface p-6 text-center shadow-soft">
          <p className="text-lg font-extrabold">View as a student to sit this exam</p>
          <p className="mt-1 text-sm font-semibold text-muted-foreground">
            {count} questions · {topic.durationMinutes} minutes
          </p>
        </div>
      )}
      {!viewing && exam.state === 'running' && <AdvancedExam topicId={topicId} storageKey={`advanced-topics:${topicId}:${me}`} title={topic.title} questions={exam.questions} secondsLeft={exam.secondsLeft} />}
      {exam.state === 'done' && <ExamReview title={topic.title} result={exam.result} reattemptHref={exam.reattempt ? `/advanced-topics/${topicId}?reattempt=1` : undefined} />}
      {ready && (
        <div className="lg:grid lg:min-h-[calc(100dvh-var(--bar-h)-var(--view-as-h,0px)-4rem)] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-4">
          <Banner
            className="hidden lg:flex"
            eyebrow={ADVANCED_TOPICS_NAME}
            title={topic.title}
            actions={
              <Link href="/advanced-topics" className={btnGhost}>
                Back to topics
              </Link>
            }
          />
          <div className="flex flex-col justify-center rounded-3xl bg-surface p-5 shadow-soft sm:p-8 lg:rounded-[1.9rem]">
            {session.actor && <p className="mb-4 text-center text-sm font-bold">This uses {session.user?.name || session.user?.email}’s one attempt.</p>}
            <StartExam pauses endpoint={api} questionCount={count} minutes={topic.durationMinutes} />
          </div>
        </div>
      )}
      {waiting && <WaitingBanner title={exam.state === 'closed' ? 'Not open right now' : `${topic.title}: questions coming soon`} back={{ href: '/advanced-topics', label: 'Back to topics' }} />}
      {waiting && (
        <EmptyState
          className="bg-surface lg:hidden"
          art={
            <span className="flex size-12 items-center justify-center rounded-2xl text-white" style={{ background: exam.state === 'closed' ? '#999fab' : '#1e3a8a' }}>
              {exam.state === 'closed' ? <Lock className="size-6" aria-hidden /> : <Hourglass className="size-6" aria-hidden />}
            </span>
          }
          title={exam.state === 'closed' ? 'Not open right now' : 'Questions coming soon'}
        />
      )}
    </div>
  )
}
