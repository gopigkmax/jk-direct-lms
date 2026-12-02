import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { ExamPaperValidationError } from '@/modules/exam-papers/domain/exam-papers'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { submitPaperQuiz } from '@/modules/exam-papers/application/use-cases'

/** Hand in a previous-paper quiz (one paper, or mixed). Marked at once; the key comes back. */
export async function POST(req: Request, ctx: { params: Promise<{ key: string }> }) {
  try {
    const session = await requirePermission('exam-paper:view')
    if (!session.user?.id) throw new ExamPaperValidationError('sign in as a student to take quizzes')
    const { key } = await ctx.params
    const body = (await req.json()) as { paperId?: unknown; questionIds?: unknown; answers?: unknown }
    const result = await submitPaperQuiz(examPaperRepository, decodeURIComponent(key), session.user.id, body)
    return NextResponse.json(result, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
