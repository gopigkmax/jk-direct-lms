import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { courseRepository } from '@/modules/courses/infrastructure/prisma-course-repository'
import { CourseNotFoundError } from '@/modules/courses/domain/course'
import { testRepository } from '@/modules/tests/infrastructure/prisma-test-repository'
import { createTest } from '@/modules/tests/application/use-cases'

/** Create a mock test inside a course (managers only). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('course:manage')
    const { id } = await ctx.params
    if (!(await courseRepository.findCourse(id))) throw new CourseNotFoundError(id)
    const body = (await req.json()) as { title?: string; durationMinutes?: number | string | null }
    const test = await createTest(testRepository, id, body)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'test.created',
      subjectKind: 'mock_test',
      subjectId: test.id,
      summary: `Created mock test “${test.title}”`,
    })
    return NextResponse.json(test, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
