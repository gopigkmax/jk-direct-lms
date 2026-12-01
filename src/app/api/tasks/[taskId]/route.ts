import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { updateTask } from '@/modules/tasks/application/use-cases'

/** Staff change a task's dates, note, question count or time limit. */
export async function PATCH(req: Request, ctx: { params: Promise<{ taskId: string }> }) {
  try {
    await requirePermission('task:manage')
    const { taskId } = await ctx.params
    await updateTask(taskRepository, taskId, (await req.json()) as Record<string, unknown>)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
