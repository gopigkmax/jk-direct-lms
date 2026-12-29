import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { deleteQuizQuestion, updateQuizQuestion } from '@/modules/subjects/application/use-cases'

/** Correct a question. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string; questionId: string }> }) {
  try {
    await requirePermission('subject:manage')
    const { id, questionId } = await ctx.params
    const body = (await req.json()) as { text?: string; options?: string[]; correctIndex?: number; explanation?: string }
    await updateQuizQuestion(subjectRepository, id, questionId, body)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; questionId: string }> }) {
  try {
    await requirePermission('subject:manage')
    const { id, questionId } = await ctx.params
    await deleteQuizQuestion(subjectRepository, id, questionId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
