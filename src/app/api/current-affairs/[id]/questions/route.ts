import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { addMonthlyQuestion } from '@/modules/tasks/application/monthly-exam'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

/** Add a question to a month's current affairs exam. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission('task:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { text?: string; options?: string[]; correctIndex?: number; explanation?: string }
    return NextResponse.json(await addMonthlyQuestion(monthlyExamRepository, id, body), { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
