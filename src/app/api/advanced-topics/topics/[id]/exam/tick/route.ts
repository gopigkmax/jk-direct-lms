import { NextResponse } from 'next/server'
import { requirePermission, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { AdvancedTopicsValidationError } from '@/modules/advanced-topics/domain/advanced-topics'
import { tickTopicExam } from '@/modules/advanced-topics/application/advanced-topics'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'

/** The exam screen's heartbeat: the seconds it was open. Leaving the screen stops it, so the clock pauses. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('advanced-topic:view')
    if (session.viewingAsRole) throw new AdvancedTopicsValidationError('view as a particular student to sit the exam')
    if (!session.user?.id || sessionCan(session, 'advanced-topic:manage')) throw new AdvancedTopicsValidationError('sign in as a student to sit the exam')
    const { id } = await ctx.params
    const body = (await req.json().catch(() => ({}))) as { seconds?: unknown }
    const now = new Date()
    return NextResponse.json(await tickTopicExam(advancedTopicsRepository, id, session.user.id, body.seconds, now))
  } catch (err) {
    return jsonError(err)
  }
}
