import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { deleteExamQuestion } from '@/modules/tasks/application/use-cases'

/** Remove a question from the weekly exam (only before anyone has sat it). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ taskId: string; questionId: string }> }) {
  try {
    await requirePermission('task:manage')
    const { taskId, questionId } = await ctx.params
    await deleteExamQuestion(taskRepository, taskId, questionId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
