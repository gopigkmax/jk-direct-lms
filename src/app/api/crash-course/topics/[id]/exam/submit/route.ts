import { NextResponse } from 'next/server'
import { requireAccess, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { CrashCourseValidationError } from '@/modules/crash-course/domain/crash-course'
import { submitTopicExam } from '@/modules/crash-course/application/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** Hand in a topic exam (one attempt). Answers back with the marks and the answer key. Open to every admitted student. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAccess()
    // One attempt only: looking around as a student must never use theirs up.
    if (session.actor) throw new CrashCourseValidationError('you are viewing as this student, so the exam cannot be started or handed in')
    if (!session.user?.id || sessionCan(session, 'task:manage')) throw new CrashCourseValidationError('sign in as a student to sit the exam')
    const { id } = await ctx.params
    const body = (await req.json()) as { answers?: unknown }
    return NextResponse.json(await submitTopicExam(crashCourseRepository, id, session.user.id, body.answers, new Date()), { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
