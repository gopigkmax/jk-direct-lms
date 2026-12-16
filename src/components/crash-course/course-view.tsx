import Link from 'next/link'
import { ArrowRight, CheckCircle2, Hourglass, ListChecks } from 'lucide-react'
import { EmptyState } from '@/components/app-shell/detail-ui'
import { card } from '@/components/app-shell/module-ui'
import { CourseHeader } from '@/components/crash-course/course-header'
import { AddMalayalam, BannerForm, TopicEditor, UploadFiles, UploadedFiles } from '@/components/crash-course/manager'
import { StudentResults } from '@/components/crash-course/results'
import { mlOf, type CrashBoard, type TopicCard } from '@/modules/crash-course/application/crash-course'
import type { CrashQuestionRow } from '@/modules/crash-course/application/ports'
import { askedCount, type StudentResult } from '@/modules/crash-course/domain/crash-course'
import { shortDate } from '@/modules/tasks/domain/task'
import { cn } from '@/lib/utils'

/**
 * The crash course page, phone first: a slim banner, then the topics. Staff also get the upload box, the
 * exam's name and date, each topic's editor, and every student's results.
 */
export function CourseView({ board, manager, questions, results }: { board: CrashBoard; manager: boolean; /** Each topic's questions, in the board's order (staff only). */ questions: CrashQuestionRow[][]; /** Set when staff are on the Results tab. */ results: StudentResult[] | null }) {
  const { course } = board
  const open = board.live || manager

  // What each uploaded file gave, from its questions.
  const files = new Map<string, { questions: number; topics: Set<string> }>()
  questions.forEach((list, i) => {
    for (const q of list) {
      if (!q.sourceFile) continue
      const f = files.get(q.sourceFile) ?? { questions: 0, topics: new Set<string>() }
      f.questions += 1
      f.topics.add(board.topics[i].topic.title)
      files.set(q.sourceFile, f)
    }
  })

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

      {manager && (
        <nav aria-label="Topics or results" className="mb-3 grid grid-cols-2 gap-1.5 rounded-full bg-surface p-1.5 shadow-soft sm:w-80">
          {[
            { href: '/crash-course', label: 'Topics', on: !results },
            { href: '/crash-course?view=results', label: 'Results', on: !!results },
          ].map((t) => (
            <Link key={t.href} href={t.href} aria-current={t.on ? 'page' : undefined} className={cn('flex h-10 items-center justify-center rounded-full text-sm font-bold', t.on ? 'bg-night text-on-night' : 'text-fg-2')}>
              {t.label}
            </Link>
          ))}
        </nav>
      )}

      {results && <StudentResults students={results} topics={board.topics.length} />}

      {manager && !results && (
        <section className={cn(card, 'mb-3 space-y-3 p-3 sm:p-4')}>
          <UploadFiles />
          <AddMalayalam missing={questions.flat().filter((q) => !mlOf(q)).length} />
          <UploadedFiles files={[...files].map(([name, f]) => ({ name, questions: f.questions, topics: [...f.topics].join(', ') }))} />
          <details className="border-t border-border pt-3">
            <summary className="cursor-pointer text-[13px] font-bold">
              Exam name and date{course.examOn && <span className="ml-2 font-semibold text-muted-foreground">{shortDate(course.examOn)}</span>}
            </summary>
            <div className="mt-3 space-y-3">
              <BannerForm heading={course.heading} subtitle={course.subtitle} examOn={course.examOn} />
              <Link href="/settings" className="inline-block text-xs font-bold text-[#1b3380]">
                Show or hide in Settings
              </Link>
            </div>
          </details>
        </section>
      )}

      {results ? null : !open ? (
        <EmptyState
          className="bg-surface"
          art={
            <span className="flex size-12 items-center justify-center rounded-2xl bg-[#1e3a8a] text-white">
              <Hourglass className="size-6" aria-hidden />
            </span>
          }
          title={board.over ? 'The course has ended' : 'Not open right now'}
          sub={
            <Link href="/dashboard" className="font-semibold text-[#1b3380]">
              Back to Home
            </Link>
          }
        />
      ) : board.topics.length === 0 ? (
        <EmptyState
          className="bg-surface"
          art={
            <span className="flex size-12 items-center justify-center rounded-2xl bg-[#1e3a8a] text-white">
              <ListChecks className="size-6" aria-hidden />
            </span>
          }
          title={manager ? 'No topics yet' : 'Topics are coming soon'}
        />
      ) : (
        <ul className={cn('grid gap-2 sm:gap-3', !manager && 'sm:grid-cols-2')}>
          {board.topics.map((t, i) => (
            <li key={t.topic.id} className={cn(card, 'p-3 sm:p-4')}>
              <TopicRow card={t} manager={manager} />
              {manager && (
                <div className="mt-3">
                  <TopicEditor
                    topic={t.topic}
                    questions={questions[i].map((x) => ({ id: x.id, text: x.text, options: x.options, correctIndex: x.correctIndex, explanation: x.explanation, checkAnswer: x.checkAnswer, mlNote: x.mlNote }))}
                    locked={t.topic.starts > 0}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** One line per topic: name and facts on the left, the one thing to do on the right. */
function TopicRow({ card: c, manager }: { card: TopicCard; manager: boolean }) {
  const { topic, score, started } = c
  const ready = topic.questions > 0
  const count = askedCount(topic)
  const href = `/crash-course/${topic.id}`
  const button = 'inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-bold'
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] leading-snug font-bold [overflow-wrap:anywhere]">{topic.title}</h2>
        <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
          {count} Q · {topic.durationMinutes} min
          {manager && topic.attempts > 0 ? ` · ${topic.attempts} done` : ''}
        </p>
        {score && (
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700">
            <CheckCircle2 className="size-3.5" aria-hidden /> {score.score} / {score.total}
          </p>
        )}
      </div>
      {score ? (
        <Link href={href} className={cn(button, 'border-[1.5px] border-night')}>
          Review
        </Link>
      ) : ready ? (
        <Link href={href} className={cn(button, manager ? 'border-[1.5px] border-night' : 'pill-btn pill-btn-yellow')}>
          {manager ? 'Try' : started ? 'Continue' : 'Start'} <ArrowRight className="size-4" aria-hidden />
        </Link>
      ) : (
        <span className="shrink-0 text-xs font-semibold text-muted-foreground">Soon</span>
      )}
    </div>
  )
}
