import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { removeMyFile } from '@/modules/tasks/application/use-cases'
import { TaskNotFoundError } from '@/modules/tasks/domain/task'

/** A student takes back one of their own files (until the teacher checks the paper). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ fileId: string }> }) {
  try {
    const session = await requirePermission('task:view')
    if (!session.user?.id) throw new TaskNotFoundError('file')
    const { fileId } = await ctx.params
    const key = await removeMyFile(taskRepository, fileId, session.user.id)
    await getStorage().deleteObject(key).catch(() => undefined)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
