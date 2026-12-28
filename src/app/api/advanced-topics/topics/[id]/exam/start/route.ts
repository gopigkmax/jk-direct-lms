import { NextResponse } from 'next/server'
import { actorIds, requirePermission, sessionCan } from '@/modules/access/session'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { jsonError } from '@/modules/shared/api'
import { AdvancedTopicsValidationError } from '@/modules/advanced-topics/domain/advanced-topics'
import { startTopicExam } from '@/modules/advanced-topics/application/advanced-topics'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'

/** Start a topic exam: the timer runs from now. For every student who can see Advanced Topics. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('advanced-topic:view')
    // Viewing as a student sits their exam for them. A role alone is nobody: it would be saved as the admin's own.
    if (session.viewingAsRole) throw new AdvancedTopicsValidationError('view as a particular student to sit the exam')
    // The director sets the exam: starting it would lock its questions for nothing.
    if (!session.user?.id || sessionCan(session, 'advanced-topic:manage')) throw new AdvancedTopicsValidationError('sign in as a student to sit the exam')
    const { id } = await ctx.params
    await startTopicExam(advancedTopicsRepository, id, session.user.id)
    // An admin using a student's one attempt is worth being able to trace.
    if (session.actor) await recordActivity(activityRepository, { ...actorIds(session), action: 'advanced_topics.exam_started', subjectKind: 'advanced_topics', subjectId: 'main', summary: 'Started an Advanced Topics exam while viewing as a student' })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
