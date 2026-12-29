import { NextResponse, after } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { translateExamsInBackground } from '@/modules/tasks/infrastructure/background-translation'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { addExamQuestion } from '@/modules/tasks/application/use-cases'
import { dateInIst } from '@/modules/tasks/domain/task'

/** Add a question to one of the week's exams. */
export async function POST(req: Request, ctx: { params: Promise<{ taskId: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { taskId } = await ctx.params
    const body = (await req.json()) as { text?: string; options?: string[]; correctIndex?: number; explanation?: string }
    const q = await addExamQuestion(taskRepository, taskId, body, dateInIst(new Date()))
    after(() => translateExamsInBackground(session.user?.id ?? null))
    return NextResponse.json(q, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
