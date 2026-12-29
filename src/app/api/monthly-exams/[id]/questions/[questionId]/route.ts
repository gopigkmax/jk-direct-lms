import { NextResponse, after } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { translateExamsInBackground } from '@/modules/tasks/infrastructure/background-translation'
import { deleteMonthlyQuestion, updateMonthlyQuestion } from '@/modules/tasks/application/monthly-exam'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

/** Correct a question (only before anyone has started the exam). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string; questionId: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id, questionId } = await ctx.params
    const body = (await req.json()) as { text?: string; options?: string[]; correctIndex?: number; explanation?: string }
    await updateMonthlyQuestion(monthlyExamRepository, id, questionId, body)
    after(() => translateExamsInBackground(session.user?.id ?? null))
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}

/** Remove a question (only before anyone has started the exam). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; questionId: string }> }) {
  try {
    await requirePermission('task:manage')
    const { id, questionId } = await ctx.params
    await deleteMonthlyQuestion(monthlyExamRepository, id, questionId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
