import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { ExamPaperValidationError } from '@/modules/exam-papers/domain/exam-papers'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { savePaperProgress, startPaper } from '@/modules/exam-papers/application/use-cases'

type Ctx = { params: Promise<{ key: string; paperId: string }> }

/** Start (or go on with) a timed paper: the server's clock starts here. */
export async function POST(_req: Request, ctx: Ctx) {
  try {
    const session = await requirePermission('exam-paper:view')
    if (!session.user?.id) throw new ExamPaperValidationError('sign in as a student to take quizzes')
    const { key, paperId } = await ctx.params
    return NextResponse.json(await startPaper(examPaperRepository, decodeURIComponent(key), paperId, session.user.id))
  } catch (err) {
    return jsonError(err)
  }
}

/** Keep the answers chosen so far, so they count even if the hand-in comes late. */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const session = await requirePermission('exam-paper:view')
    if (!session.user?.id) throw new ExamPaperValidationError('sign in as a student to take quizzes')
    const { key, paperId } = await ctx.params
    const body = (await req.json()) as { answers?: unknown }
    await savePaperProgress(examPaperRepository, decodeURIComponent(key), paperId, session.user.id, body.answers)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
