import { NextResponse } from 'next/server'
import { actorIds, requirePermission, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { courseRepository } from '@/modules/courses/infrastructure/prisma-course-repository'
import { createCourse, listCourses } from '@/modules/courses/application/use-cases'

export async function GET() {
  try {
    const session = await requirePermission('course:view')
    const courses = await listCourses(courseRepository, {
      canManage: sessionCan(session, 'course:manage'),
    })
    return NextResponse.json(courses)
  } catch (err) {
    return jsonError(err)
  }
}

export async function POST(req: Request) {
  try {
    const session = await requirePermission('course:manage')
    const body = (await req.json()) as { title?: string; description?: string | null }
    const course = await createCourse(courseRepository, body)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'course.created',
      subjectKind: 'course',
      subjectId: course.id,
      summary: `Created course “${course.title}”`,
    })
    return NextResponse.json(course, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
