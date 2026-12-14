import { NextResponse } from 'next/server'
import { requirePermission, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { testRepository } from '@/modules/tests/infrastructure/prisma-test-repository'
import { submitAttempt } from '@/modules/tests/application/use-cases'
import { TestValidationError } from '@/modules/tests/domain/mock-test'

/** A student submits their answers; the marks and the answer key come back. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('course:view')
    const appUserId = session.user?.id
    if (!appUserId) throw new TestValidationError('sign in as a student to take tests')
    const { id } = await ctx.params
    const body = (await req.json()) as { answers?: (number | null)[] }
    if (!Array.isArray(body.answers)) throw new TestValidationError('answers are required')
    const result = await submitAttempt(testRepository, id, appUserId, body.answers, { canRetake: sessionCan(session, 'course:manage') })
    return NextResponse.json(result, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
