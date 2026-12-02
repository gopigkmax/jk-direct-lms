import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { addPaperQuestion } from '@/modules/exam-papers/application/use-cases'

/** Staff: type a question into a paper. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission('exam-paper:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { text?: string; options?: string[]; correctIndex?: number; explanation?: string }
    await addPaperQuestion(examPaperRepository, id, body)
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
