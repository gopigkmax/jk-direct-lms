import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { deletePaperQuestion } from '@/modules/exam-papers/application/use-cases'

/** Staff: take a question off a paper. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; questionId: string }> }) {
  try {
    await requirePermission('exam-paper:manage')
    const { id, questionId } = await ctx.params
    await deletePaperQuestion(examPaperRepository, id, questionId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
