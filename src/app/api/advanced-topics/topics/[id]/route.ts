import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { jsonError } from '@/modules/shared/api'
import { deleteTopic, updateTopic } from '@/modules/advanced-topics/application/advanced-topics'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'

/** Rename a topic, or change its time limit or how many questions it asks. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission('advanced-topic:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { title?: string; durationMinutes?: number; questionLimit?: number | string | null }
    await updateTopic(advancedTopicsRepository, id, body)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}

/** Remove a topic, with its questions and any results on it. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('advanced-topic:manage')
    const { id } = await ctx.params
    const topic = await deleteTopic(advancedTopicsRepository, id)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'advanced_topics.topic_removed', subjectKind: 'advanced_topics', subjectId: 'main', summary: `Removed Advanced Topics topic “${topic.title}” (${topic.attempts} results)` })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
