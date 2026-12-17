import { NextResponse } from 'next/server'
import { requireAccess, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { dateInIst } from '@/modules/tasks/domain/task'
import { CrashCourseValidationError } from '@/modules/crash-course/domain/crash-course'
import { tickTopicExam } from '@/modules/crash-course/application/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** The exam screen's heartbeat: the seconds it was open. Leaving the screen stops it, so the clock pauses. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAccess()
    if (session.viewingAsRole) throw new CrashCourseValidationError('view as a particular student to sit the exam')
    if (!session.user?.id || sessionCan(session, 'task:manage')) throw new CrashCourseValidationError('sign in as a student to sit the exam')
    const { id } = await ctx.params
    const body = (await req.json().catch(() => ({}))) as { seconds?: unknown }
    const now = new Date()
    return NextResponse.json(await tickTopicExam(crashCourseRepository, id, session.user.id, body.seconds, now, dateInIst(now)))
  } catch (err) {
    return jsonError(err)
  }
}
