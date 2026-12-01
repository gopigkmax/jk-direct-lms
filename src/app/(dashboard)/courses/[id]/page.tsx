import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft, ClipboardList, FileText, PlayCircle, Timer } from 'lucide-react'
import { requireAccess, sessionCan } from '@/modules/access/session'
import { courseRepository } from '@/modules/courses/infrastructure/prisma-course-repository'
import { getCourseWithLessons } from '@/modules/courses/application/use-cases'
import { testRepository } from '@/modules/tests/infrastructure/prisma-test-repository'
import { listTestsForCourse } from '@/modules/tests/application/use-cases'
import { AddLessonForm, AddTestForm, PublishToggle } from './manage-forms'

export default async function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAccess()
  if (!sessionCan(session, 'course:view')) notFound()
  const { id } = await params
  const canManage = sessionCan(session, 'course:manage')
  const found = await getCourseWithLessons(courseRepository, id, { canManage })
  if (!found) notFound()
  const { course, lessons } = found
  const tests = await listTestsForCourse(testRepository, id)

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-gradient-to-br from-[#14153b] to-[#2757b8] p-6 text-white sm:p-8">
        <Link href="/courses" className="inline-flex items-center text-sm text-white/70 hover:text-white">
          <ChevronLeft className="size-4" aria-hidden /> All courses
        </Link>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">{course.title}</h1>
            {course.description && <p className="mt-1 text-sm text-white/80">{course.description}</p>}
            <p className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full bg-white/15 px-3 py-1">{lessons.length} classes</span>
              <span className="rounded-full bg-[#f2b705] px-3 py-1 text-[#14153b]">{tests.length} mock tests</span>
            </p>
          </div>
          {canManage && (
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                {course.published ? 'Live' : 'Draft'}
              </span>
              <PublishToggle courseId={course.id} published={course.published} />
            </div>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold tracking-tight">Classes &amp; study materials</h2>
        {canManage && <AddLessonForm courseId={course.id} />}
        {lessons.length === 0 ? (
          <div className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
            No classes yet
          </div>
        ) : (
          <ol className="space-y-3">
            {lessons.map((l, i) => (
              <li key={l.id} className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f2b705] text-sm font-bold text-[#14153b]">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1 space-y-3">
                    <h3 className="font-semibold leading-snug">{l.title}</h3>
                    {l.videoUrl && (
                      <a
                        href={l.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 items-center gap-2 rounded-full bg-[#14153b] px-4 text-sm font-semibold text-white transition hover:bg-[#2757b8]"
                      >
                        <PlayCircle className="size-4" aria-hidden /> Watch class
                      </a>
                    )}
                    {l.notes && (
                      <div className="rounded-xl bg-muted p-3">
                        <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          <FileText className="size-3.5" aria-hidden /> Study materials
                        </p>
                        <p className="whitespace-pre-wrap text-sm leading-relaxed">{l.notes}</p>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold tracking-tight">Mock tests</h2>
        {canManage && <AddTestForm courseId={course.id} />}
        {tests.length === 0 ? (
          <div className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
            No mock tests yet
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {tests.map((t) => (
              <Link
                key={t.id}
                href={`/tests/${t.id}`}
                className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#14153b] text-[#f2b705]">
                  <ClipboardList className="size-5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{t.title}</span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    {t.questionCount} questions
                    {t.durationMinutes && (
                      <span className="inline-flex items-center gap-1">
                        <Timer className="size-3" aria-hidden /> {t.durationMinutes} min
                      </span>
                    )}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
