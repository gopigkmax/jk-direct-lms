import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { resetAttempt } from '@/modules/crash-course/application/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** Give one student their attempt on a topic back. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; userId: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id, userId } = await ctx.params
    const topic = await resetAttempt(crashCourseRepository, id, userId)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'crash_course.attempt_reset', subjectKind: 'crash_course', subjectId: 'main', summary: `Reset one student's exam on “${topic.title}”` })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
