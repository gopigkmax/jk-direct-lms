import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { submitTaskExam } from '@/modules/tasks/application/use-cases'
import { TaskValidationError } from '@/modules/tasks/domain/task'

/** Hand in the weekly exam (one attempt). Answers back with the marks and the answer key. */
export async function POST(req: Request, ctx: { params: Promise<{ taskId: string }> }) {
  try {
    const session = await requirePermission('task:view')
    if (!session.user?.id) throw new TaskValidationError('sign in as a student to sit the exam')
    const { taskId } = await ctx.params
    const body = (await req.json()) as { answers?: unknown }
    const result = await submitTaskExam(taskRepository, taskId, session.user.id, body.answers, new Date())
    return NextResponse.json(result, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
