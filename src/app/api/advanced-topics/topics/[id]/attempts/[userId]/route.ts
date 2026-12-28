import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { resetAttempt } from '@/modules/advanced-topics/application/advanced-topics'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'

/** Give one student their attempt on a topic back. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; userId: string }> }) {
  try {
    const session = await requirePermission('advanced-topic:manage')
    const { id, userId } = await ctx.params
    const topic = await resetAttempt(advancedTopicsRepository, id, userId)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'advanced_topics.attempt_reset', subjectKind: 'advanced_topics', subjectId: 'main', summary: `Reset one student's exam on “${topic.title}”` })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
