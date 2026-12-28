import { NextResponse, after } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { deleteQuestion, editQuestion } from '@/modules/advanced-topics/application/advanced-topics'
import { translateInBackground } from '@/modules/advanced-topics/infrastructure/background-translation'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'

/** Remove a question (only before anyone has started the topic). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; questionId: string }> }) {
  try {
    await requirePermission('advanced-topic:manage')
    const { id, questionId } = await ctx.params
    await deleteQuestion(advancedTopicsRepository, id, questionId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}

/** Correct a question (only before anyone has started the topic). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string; questionId: string }> }) {
  try {
    const session = await requirePermission('advanced-topic:manage')
    const { id, questionId } = await ctx.params
    const body = (await req.json()) as { text?: string; options?: string[]; correctIndex?: number; explanation?: string }
    await editQuestion(advancedTopicsRepository, id, questionId, body)
    after(() => translateInBackground(session.user?.id ?? null))
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
