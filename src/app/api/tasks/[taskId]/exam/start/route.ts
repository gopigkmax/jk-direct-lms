import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { startTaskExam } from '@/modules/tasks/application/use-cases'
import { TaskValidationError } from '@/modules/tasks/domain/task'

/** Start the weekly exam: the timer runs from now. */
export async function POST(_req: Request, ctx: { params: Promise<{ taskId: string }> }) {
  try {
    const session = await requirePermission('task:view')
    if (!session.user?.id) throw new TaskValidationError('sign in as a student to sit the exam')
    const { taskId } = await ctx.params
    await startTaskExam(taskRepository, taskId, session.user.id, new Date())
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
