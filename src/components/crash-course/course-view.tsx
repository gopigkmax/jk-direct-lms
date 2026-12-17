import Link from 'next/link'
import { ArrowRight, CheckCircle2, Clock, Hourglass, ListChecks, RotateCcw, Settings2, Users } from 'lucide-react'
import { EmptyState } from '@/components/app-shell/detail-ui'
import { CourseHeader } from '@/components/crash-course/course-header'
import { BannerForm, CourseSwitch, UploadFiles, UploadedFiles } from '@/components/crash-course/manager'
import { StudentResults } from '@/components/crash-course/results'
import { box } from '@/components/crash-course/shared'
import { TopicList } from '@/components/crash-course/topic-list'
import type { CrashBoard, TopicCard } from '@/modules/crash-course/application/crash-course'
import { askedCount, percentOf, type StudentResult } from '@/modules/crash-course/domain/crash-course'
import { cn } from '@/lib/utils'

export type CourseTab = 'topics' | 'students' | 'settings'

/**
 * The crash course page, phone first. Students: their progress, then one card per exam. Staff: three tabs,
 * Topics (upload and set up), Students (marks) and Settings (show or hide, exam date, files).
 */
export function CourseView({ board, manager, tab, files, results }: { board: CrashBoard; manager: boolean; tab: CourseTab; /** Every uploaded file (Settings tab). */ files: { name: string; questions: number; topics: string }[]; /** Set on the Students tab. */ results: StudentResult[] | null }) {
  const { course } = board
  const tabs = [
    { key: 'topics', href: '/crash-course', label: 'Topics', icon: ListChecks },
    { key: 'students', href: '/crash-course?view=students', label: 'Students', icon: Users },
    { key: 'settings', href: '/crash-course?view=settings', label: 'Settings', icon: Settings2 },
  ] as const

  return (
    <div className="mx-auto max-w-5xl">
      <CourseHeader
        back={{ href: '/dashboard', label: 'Back to Home' }}
        title={course.heading}
        sub={course.subtitle}
        right={
          <>
            {course.countdown && <span className="rounded-full bg-[#f2b705] px-2.5 py-1 text-[#0a1a3f]">{course.countdown}</span>}
            {manager && <span className="rounded-full bg-white/15 px-2.5 py-1">{board.live ? 'Showing' : 'Hidden'}</span>}
          </>
        }
      />

      {manager ? (
        <>
          <nav aria-label="Crash course sections" className="mb-3 grid grid-cols-3 gap-2 sm:gap-3">
            {tabs.map((t) => (
              <Link key={t.key} href={t.href} aria-current={tab === t.key ? 'page' : undefined} className={cn('flex h-16 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-[#1e3a8a] text-sm font-extrabold shadow-soft sm:h-14 sm:flex-row sm:gap-2.5 sm:text-base', tab === t.key ? 'bg-[#1e3a8a] text-white' : 'bg-surface text-[#1e3a8a]')}>
                <t.icon className={cn('size-5', tab === t.key && 'text-[#f2b705]')} aria-hidden /> {t.label}
              </Link>
            ))}
          </nav>

          {tab === 'students' && results && <StudentResults students={results} topics={board.topics.filter(({ topic }) => topic.questions > 0).map(({ topic }) => ({ id: topic.id, title: topic.title }))} />}
          {tab === 'topics' && (
            <div className="space-y-4">
              <UploadFiles />
              {board.topics.length > 0 && <TopicList topics={board.topics.map(({ topic }) => ({ id: topic.id, title: topic.title, asked: askedCount(topic), minutes: topic.durationMinutes, done: topic.attempts }))} />}
            </div>
          )}
          {tab === 'settings' && (
            <div className="space-y-3">
              <section className={box}>
                <h2 className="mb-3 text-base font-extrabold">Show to students</h2>
                <CourseSwitch enabled={course.enabled} />
              </section>
              <section className={box}>
                <h2 className="mb-3 text-base font-extrabold">Exam name and date</h2>
                <BannerForm heading={course.heading} subtitle={course.subtitle} examOn={course.examOn} />
              </section>
              <UploadedFiles files={files} />
            </div>
          )}
        </>
      ) : (
        <StudentTopics board={board} />
      )}
    </div>
  )
}

function StudentTopics({ board }: { board: CrashBoard }) {
  const art = (Icon: typeof Hourglass) => (
    <span className="flex size-12 items-center justify-center rounded-2xl bg-[#1e3a8a] text-white">
      <Icon className="size-6" aria-hidden />
    </span>
  )
  if (!board.live)
    return (
      <EmptyState
        className="bg-surface"
        art={art(Hourglass)}
        title={board.over ? 'The course has ended' : 'Not open right now'}
        sub={
          <Link href="/dashboard" className="font-semibold text-[#1b3380]">
            Back to Home
          </Link>
        }
      />
    )
  if (board.topics.length === 0) return <EmptyState className="bg-surface" art={art(ListChecks)} title="Topics are coming soon" />

  const done = board.topics.filter((t) => t.score)
  const got = done.reduce((n, t) => n + t.score!.score, 0)
  const of = done.reduce((n, t) => n + t.score!.total, 0)
  const all = board.topics.length
  return (
    <div className="space-y-3">
      <section className={cn(box, 'flex items-center gap-4')}>
        <div className="min-w-0 flex-1">
          <p className="text-base font-extrabold">
            {done.length} of {all} exams finished
          </p>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-[#e6e9f3]" aria-hidden>
            <div className="h-full rounded-full bg-[#f2b705]" style={{ width: `${percentOf(done.length, all)}%` }} />
          </div>
        </div>
        {done.length > 0 && (
          <div className="shrink-0 text-right">
            <b className="block text-3xl leading-none tabular-nums">{percentOf(got, of)}%</b>
            <span className="text-xs font-bold text-muted-foreground">your marks</span>
          </div>
        )}
      </section>
      <ol className="grid gap-3 sm:grid-cols-2">
        {board.topics.map((t, i) => (
          <StudentTopic key={t.topic.id} card={t} n={i + 1} />
        ))}
      </ol>
    </div>
  )
}

/** One exam: what it is, and one full-width button. */
function StudentTopic({ card: c, n }: { card: TopicCard; n: number }) {
  const { topic, score, started } = c
  const href = `/crash-course/${topic.id}`
  const button = 'mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold'
  return (
    <li className={cn(box, 'flex flex-col')}>
      <div className="flex flex-1 items-start gap-3">
        <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-2xl text-base font-extrabold', score ? 'bg-emerald-600 text-white' : 'bg-[#1e3a8a] text-white')}>{score ? <CheckCircle2 className="size-5" aria-label="Finished" /> : n}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base leading-snug font-extrabold [overflow-wrap:anywhere]">{topic.title}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
            <Clock className="size-3.5" aria-hidden /> {askedCount(topic)} questions · {topic.durationMinutes} min
          </p>
        </div>
      </div>
      {score ? (
        <div className="mt-4">
          <p>
            <b className="text-3xl leading-none tabular-nums">{score.score}</b>
            <span className="text-sm font-bold text-muted-foreground"> / {score.total}</span>
          </p>
          <div className="mt-3 flex gap-2">
            {topic.questions > 0 && (
              <Link href={`${href}?reattempt=1`} className={cn(button, 'pill-btn pill-btn-yellow mt-0 min-w-0 flex-1')}>
                <RotateCcw className="size-4" aria-hidden /> Reattempt
              </Link>
            )}
            <Link href={href} className={cn(button, 'mt-0 min-w-0 flex-1 border-2 border-[#1e3a8a]')}>
              Review
            </Link>
          </div>
        </div>
      ) : topic.questions > 0 ? (
        <Link href={href} className={cn(button, 'pill-btn pill-btn-yellow')}>
          {started ? 'Continue exam' : 'Start exam'} <ArrowRight className="size-4" aria-hidden />
        </Link>
      ) : (
        <span className={cn(button, 'bg-[#EEF0F8] text-muted-foreground')}>Coming soon</span>
      )}
    </li>
  )
}
