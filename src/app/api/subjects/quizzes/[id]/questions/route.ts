import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { addQuizQuestion } from '@/modules/subjects/application/use-cases'

/** Add a question to a quiz (until someone has taken it). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission('subject:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { text?: string; options?: string[]; correctIndex?: number; explanation?: string }
    const q = await addQuizQuestion(subjectRepository, id, body)
    return NextResponse.json(q, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
