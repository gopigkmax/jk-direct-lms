import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { courseRepository } from '@/modules/courses/infrastructure/prisma-course-repository'
import { addLesson } from '@/modules/courses/application/use-cases'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('course:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { title?: string; notes?: string | null; videoUrl?: string | null }
    const lesson = await addLesson(courseRepository, id, body)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'lesson.created',
      subjectKind: 'lesson',
      subjectId: lesson.id,
      summary: `Added class “${lesson.title}”`,
    })
    return NextResponse.json(lesson, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
