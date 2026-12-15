import Link from 'next/link'
import { BookOpen, ChevronRight, GraduationCap } from 'lucide-react'
import { requireAccess, sessionCan } from '@/modules/access/session'
import { courseRepository } from '@/modules/courses/infrastructure/prisma-course-repository'
import { listCourses } from '@/modules/courses/application/use-cases'
import { CreateCourseForm } from './create-course-form'

// A few brand-led gradients so every course card has its own colour.
const TONES = [
  'from-[#14153b] to-[#2757b8]',
  'from-[#2757b8] to-[#14153b]',
  'from-[#14153b] to-[#5b3fb8]',
  'from-[#7a5d00] to-[#14153b]',
]

export default async function CoursesPage() {
  const session = await requireAccess()
  if (!sessionCan(session, 'course:view')) {
    return (
      <div className="rounded-2xl border border-dashed py-14 text-center">
        <p className="text-sm font-semibold">Classes aren’t part of your account yet</p>
        <p className="mt-1 text-sm text-muted-foreground">Ask JK Direct to enable your access.</p>
      </div>
    )
  }
  const canManage = sessionCan(session, 'course:manage')
  const courses = await listCourses(courseRepository, { canManage })
  const firstName = session.user?.name?.split(' ')[0]

  return (
    <div className="space-y-5">
      {canManage ? (
        <h1 className="text-2xl font-bold sm:text-3xl">Courses</h1>
      ) : (
        <section className="relative overflow-hidden rounded-3xl bg-lilac p-5 text-fg sm:p-8">
          <p className="text-[13px] font-medium text-sub">JK Direct · Smart Class</p>
          <h1 className="mt-1 text-2xl font-bold leading-tight sm:text-3xl">
            {firstName ? `Hi ${firstName}, ` : ''}your direct route to a rank.
          </h1>
        </section>
      )}

      {canManage && <CreateCourseForm />}

      {courses.length === 0 ? (
        <div className="rounded-2xl border border-dashed py-14 text-center">
          <GraduationCap className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <p className="mt-3 text-sm font-semibold">No courses yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {canManage ? 'Add the first course above.' : 'New courses will appear here soon.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c, i) => (
            <Link
              key={c.id}
              href={`/courses/${c.id}`}
              className="group overflow-hidden rounded-2xl border bg-card shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
            >
              <div className={`flex h-24 items-end bg-gradient-to-br ${TONES[i % TONES.length]} p-4`}>
                <BookOpen className="size-7 text-[#f2b705]" aria-hidden />
                {canManage && (
                  <span
                    className={`ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      c.published ? 'bg-[#f2b705] text-[#14153b]' : 'bg-white/20 text-white'
                    }`}
                  >
                    {c.published ? 'Live' : 'Draft'}
                  </span>
                )}
              </div>
              <div className="p-4">
                <h2 className="font-semibold leading-snug">{c.title}</h2>
                {c.description && (
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{c.description}</p>
                )}
                <span className="mt-3 inline-flex items-center text-sm font-semibold text-[#2757b8]">
                  Open course <ChevronRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
