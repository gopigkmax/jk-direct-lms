import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { deleteMonthlyQuestion, updateMonthlyQuestion } from '@/modules/tasks/application/monthly-exam'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

/** Correct a question (only before anyone has started the exam). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string; questionId: string }> }) {
  try {
    await requirePermission('task:manage')
    const { id, questionId } = await ctx.params
    const body = (await req.json()) as { text?: string; options?: string[]; correctIndex?: number; explanation?: string }
    await updateMonthlyQuestion(monthlyExamRepository, id, questionId, body)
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
