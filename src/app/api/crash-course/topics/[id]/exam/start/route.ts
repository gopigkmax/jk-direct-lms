import { NextResponse } from 'next/server'
import { requireAccess, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { dateInIst } from '@/modules/tasks/domain/task'
import { CrashCourseValidationError } from '@/modules/crash-course/domain/crash-course'
import { startTopicExam } from '@/modules/crash-course/application/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** Start a topic exam: the timer runs from now. Open to every admitted student. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAccess()
    // One attempt only: looking around as a student must never use theirs up.
    if (session.actor) throw new CrashCourseValidationError('you are viewing as this student, so the exam cannot be started or handed in')
    // The director sets the exam: starting it would lock its questions for nothing.
    if (!session.user?.id || sessionCan(session, 'task:manage')) throw new CrashCourseValidationError('sign in as a student to sit the exam')
    const { id } = await ctx.params
    const now = new Date()
    await startTopicExam(crashCourseRepository, id, session.user.id, now, dateInIst(now))
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
