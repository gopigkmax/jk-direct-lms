import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { courseRepository } from '@/modules/courses/infrastructure/prisma-course-repository'
import { publishCourse } from '@/modules/courses/application/use-cases'

/** Publish or unpublish a course (drafts are visible to managers only). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('course:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { published?: boolean }
    const course = await publishCourse(courseRepository, id, body.published === true)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: course.published ? 'course.published' : 'course.unpublished',
      subjectKind: 'course',
      subjectId: course.id,
      summary: `${course.published ? 'Published' : 'Unpublished'} course “${course.title}”`,
    })
    return NextResponse.json(course)
  } catch (err) {
    return jsonError(err)
  }
}
