import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { deletePracticeQuiz } from '@/modules/subjects/application/use-cases'
import { SubjectNotFoundError } from '@/modules/subjects/domain/subjects'

/** A student removes one of their own practice quizzes. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('subject:practice')
    if (!session.user?.id) throw new SubjectNotFoundError('quiz')
    const { id } = await ctx.params
    await deletePracticeQuiz(subjectRepository, id, session.user.id)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
