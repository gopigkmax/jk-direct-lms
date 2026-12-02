import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { requestUpload } from '@/modules/storage/application/uploads'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { examPaperFolder } from '@/modules/tasks/application/use-cases'
import { TaskNotFoundError } from '@/modules/tasks/domain/task'

/** Step 1 of uploading a question paper for the weekly exam: sign a PUT straight to the bucket. */
export async function POST(req: Request, ctx: { params: Promise<{ taskId: string }> }) {
  try {
    await requirePermission('task:manage')
    const { taskId } = await ctx.params
    if (!(await taskRepository.findTask(taskId))) throw new TaskNotFoundError('task')
    const body = (await req.json()) as { filename?: string; contentType?: string; bytes?: number }
    const signed = await requestUpload(getStorage(), { folder: examPaperFolder(taskId), filename: body.filename ?? 'paper', contentType: body.contentType ?? '', declaredBytes: body.bytes ?? 0 })
    return NextResponse.json(signed)
  } catch (err) {
    return jsonError(err)
  }
}
