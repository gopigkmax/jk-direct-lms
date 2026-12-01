import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { submitQuiz } from '@/modules/subjects/application/use-cases'
import { SubjectValidationError } from '@/modules/subjects/domain/subjects'

/** Hand in a quiz. Marked straight away; answers come back with the key. */
export async function POST(req: Request, ctx: { params: Promise<{ key: string; quizId: string }> }) {
  try {
    const session = await requirePermission('subject:view')
    if (!session.user?.id) throw new SubjectValidationError('sign in as a student to take quizzes')
    const { key, quizId } = await ctx.params
    const body = (await req.json()) as { answers?: unknown }
    const result = await submitQuiz(subjectRepository, key, quizId, session.user.id, body.answers)
    return NextResponse.json(result, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
