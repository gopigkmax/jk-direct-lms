import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { jsonError } from '@/modules/shared/api'
import { deleteTopic, updateTopic } from '@/modules/crash-course/application/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** Rename a topic, or change its time limit or how many questions it asks. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission('task:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { title?: string; durationMinutes?: number; questionLimit?: number | string | null }
    await updateTopic(crashCourseRepository, id, body)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}

/** Remove a topic, with its questions and any results on it. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id } = await ctx.params
    const topic = await deleteTopic(crashCourseRepository, id)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'crash_course.topic_removed', subjectKind: 'crash_course', subjectId: 'main', summary: `Removed the crash course topic “${topic.title}” (${topic.attempts} results)` })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
