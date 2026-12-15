import Link from 'next/link'
import { ArrowRight, CheckCircle2, GraduationCap, Hourglass, Clock, ListChecks } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { DetailHero, EmptyState, HeroChip } from '@/components/app-shell/detail-ui'
import { card } from '@/components/app-shell/module-ui'
import { BannerForm, CourseSwitch, TopicEditor, UploadFiles } from '@/components/crash-course/manager'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'
import { getBanner, getBoard, type TopicCard } from '@/modules/crash-course/application/crash-course'
import { dateInIst, shortDate } from '@/modules/tasks/domain/task'
import { cn } from '@/lib/utils'

/**
 * The crash course: one page of small topics. Every student sees them (while the director has the course on)
 * and starts each topic's exam from here; the director adds topics and questions on this same page.
 */
export default async function CrashCoursePage() {
  const session = await getAccessSession()
  if (!session) return <NotInYourRole what="the crash course" />
  const today = dateInIst(new Date())
  // Looking after the exam night clears the questions (the banner does the same on Home).
  await getBanner(crashCourseRepository, today).catch(() => null)
  const manager = sessionCan(session, 'task:manage')
  const board = await getBoard(crashCourseRepository, session.user?.id ?? null, today)
  const { course } = board
  const open = board.live || manager

  const questions = manager ? await Promise.all(board.topics.map((t) => crashCourseRepository.listQuestions(t.topic.id))) : []

  return (
    <div className="mx-auto max-w-5xl">
      <DetailHero
        back={{ href: '/dashboard', label: 'Home' }}
        hex="#1e3a8a"
        art={
          <span className="flex size-12 items-center justify-center rounded-xl bg-[#f2b705] text-[#0a1a3f]">
            <GraduationCap className="size-7" aria-hidden />
          </span>
        }
        eyebrow="Crash course"
        title={course.heading}
        sub={course.subtitle ?? undefined}
        chips={
          <>
            {course.countdown && <HeroChip icon={Hourglass}>{course.countdown}</HeroChip>}
            <HeroChip icon={ListChecks}>
              {board.topics.length} {board.topics.length === 1 ? 'topic' : 'topics'}
            </HeroChip>
            {manager && <HeroChip tone={board.live ? 'live' : 'plain'}>{board.live ? 'Showing on Home' : 'Hidden from students'}</HeroChip>}
          </>
        }
      />
      <AgentNotes place="crash-course" label="Crash course" />

      {manager && (
        <section className={cn(card, 'mb-4 space-y-3 p-4 max-sm:p-3')}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div>
              <CourseSwitch enabled={course.enabled} />
              <p className="mt-1 text-xs text-muted-foreground">
                {course.examOn ? `Hides itself after the night of ${shortDate(course.examOn)}, then the questions are cleared. Scores stay.` : 'No exam date set: it stays until you switch it off.'}
              </p>
            </div>
            <UploadFiles />
          </div>
          <details className="group border-t border-border pt-3">
            <summary className="cursor-pointer text-[13px] font-bold">Banner words and exam date</summary>
            <div className="mt-3">
              <BannerForm heading={course.heading} subtitle={course.subtitle} examOn={course.examOn} />
            </div>
          </details>
        </section>
      )}

      {!open ? (
        <EmptyState
          className="bg-surface"
          art={
            <span className="flex size-12 items-center justify-center rounded-2xl bg-[#1e3a8a] text-white">
              <Hourglass className="size-6" aria-hidden />
            </span>
          }
          title={board.over ? 'The crash course has ended' : 'The crash course is not open right now'}
          sub={<Link href="/dashboard" className="font-semibold text-[#1b3380]">Back to Home</Link>}
        />
      ) : board.topics.length === 0 ? (
        <EmptyState
          className="bg-surface"
          art={
            <span className="flex size-12 items-center justify-center rounded-2xl bg-[#1e3a8a] text-white">
              <ListChecks className="size-6" aria-hidden />
            </span>
          }
          title={manager ? 'Upload a PDF and its topics appear here' : 'Topics are coming soon'}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {board.topics.map((t, i) => (
            <li key={t.topic.id} className={cn(card, 'flex flex-col gap-3 p-4 max-sm:p-3.5')}>
              <TopicBody card={t} manager={manager} />
              {manager && <TopicEditor topic={t.topic} questions={questions[i].map((x) => ({ id: x.id, text: x.text }))} locked={t.topic.starts > 0} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function TopicBody({ card: c, manager }: { card: TopicCard; manager: boolean }) {
  const { topic, score, started } = c
  const ready = topic.questions > 0
  const href = `/crash-course/${topic.id}`
  return (
    <>
      <div>
        <h2 className="text-[15px] leading-snug font-bold [overflow-wrap:anywhere]">{topic.title}</h2>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-semibold text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <ListChecks className="size-3.5" aria-hidden /> {topic.questions} {topic.questions === 1 ? 'question' : 'questions'}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" aria-hidden /> {topic.durationMinutes} min
          </span>
          {manager && (
            <span>
              {topic.attempts} handed in
            </span>
          )}
        </p>
      </div>
      {!manager && (
        <div className="mt-auto flex items-center justify-between gap-3">
          {score ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-700">
                <CheckCircle2 className="size-4" aria-hidden /> {score.score} / {score.total}
              </span>
              <Link href={href} className="inline-flex h-9 items-center gap-1.5 rounded-full border-[1.5px] border-night px-4 text-[13px] font-bold">
                Review answers
              </Link>
            </>
          ) : ready ? (
            <>
              <span className="text-xs font-semibold text-muted-foreground">{started ? 'In progress' : 'One attempt'}</span>
              <Link href={href} className="pill-btn pill-btn-yellow inline-flex h-9 items-center gap-1.5 px-4 text-[13px]">
                {started ? 'Continue exam' : 'Start exam'} <ArrowRight className="size-4" aria-hidden />
              </Link>
            </>
          ) : (
            <span className="text-xs font-semibold text-muted-foreground">Questions coming soon</span>
          )}
        </div>
      )}
    </>
  )
}
