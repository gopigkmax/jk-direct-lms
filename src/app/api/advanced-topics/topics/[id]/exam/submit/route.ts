import { NextResponse } from 'next/server'
import { requirePermission, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { AdvancedTopicsValidationError } from '@/modules/advanced-topics/domain/advanced-topics'
import { submitTopicExam } from '@/modules/advanced-topics/application/advanced-topics'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'

/** Hand in a topic exam (one attempt). Answers back with the marks and the answer key. For every student who can see Advanced Topics. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('advanced-topic:view')
    if (session.viewingAsRole) throw new AdvancedTopicsValidationError('view as a particular student to sit the exam')
    if (!session.user?.id || sessionCan(session, 'advanced-topic:manage')) throw new AdvancedTopicsValidationError('sign in as a student to sit the exam')
    const { id } = await ctx.params
    const body = (await req.json()) as { answers?: unknown }
    return NextResponse.json(await submitTopicExam(advancedTopicsRepository, id, session.user.id, body.answers, new Date()), { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
