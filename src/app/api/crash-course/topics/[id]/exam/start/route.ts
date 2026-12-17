import { NextResponse } from 'next/server'
import { actorIds, requireAccess, sessionCan } from '@/modules/access/session'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { jsonError } from '@/modules/shared/api'
import { dateInIst } from '@/modules/tasks/domain/task'
import { CrashCourseValidationError } from '@/modules/crash-course/domain/crash-course'
import { startTopicExam } from '@/modules/crash-course/application/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** Start a topic exam: the timer runs from now. Open to every admitted student. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAccess()
    // Viewing as a student sits their exam for them. A role alone is nobody: it would be saved as the admin's own.
    if (session.viewingAsRole) throw new CrashCourseValidationError('view as a particular student to sit the exam')
    // The director sets the exam: starting it would lock its questions for nothing.
    if (!session.user?.id || sessionCan(session, 'task:manage')) throw new CrashCourseValidationError('sign in as a student to sit the exam')
    const { id } = await ctx.params
    const now = new Date()
    await startTopicExam(crashCourseRepository, id, session.user.id, now, dateInIst(now))
    // An admin using a student's one attempt is worth being able to trace.
    if (session.actor) await recordActivity(activityRepository, { ...actorIds(session), action: 'crash_course.exam_started', subjectKind: 'crash_course', subjectId: 'main', summary: 'Started a crash course exam while viewing as a student' })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
