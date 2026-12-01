import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { addExamQuestion } from '@/modules/mentorship/application/use-cases'

export async function POST(req: Request, ctx: { params: Promise<{ examId: string }> }) {
  try {
    await requirePermission('smart-topic:manage')
    const { examId } = await ctx.params
    const body = (await req.json()) as { text?: string; options?: string[]; correctIndex?: number; explanation?: string }
    const q = await addExamQuestion(programmeRepository, examId, body)
    return NextResponse.json({ id: q.id }, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
