import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { testRepository } from '@/modules/tests/infrastructure/prisma-test-repository'
import { addQuestion } from '@/modules/tests/application/use-cases'

/** Add a question to a mock test (managers only). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('course:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as {
      text?: string
      options?: string[]
      correctIndex?: number
      explanation?: string | null
    }
    const q = await addQuestion(testRepository, id, body)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'question.created',
      subjectKind: 'question',
      subjectId: q.id,
      summary: 'Added a mock test question',
    })
    return NextResponse.json({ id: q.id }, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
