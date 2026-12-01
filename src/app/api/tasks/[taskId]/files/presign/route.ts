import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { requestUpload } from '@/modules/storage/application/uploads'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { prepareTaskUpload } from '@/modules/tasks/application/use-cases'
import { TaskValidationError, dateInIst } from '@/modules/tasks/domain/task'

/** Step 1 of handing in a page: sign a PUT straight to the bucket, into the student's own folder. */
export async function POST(req: Request, ctx: { params: Promise<{ taskId: string }> }) {
  try {
    const session = await requirePermission('task:view')
    if (!session.user?.id) throw new TaskValidationError('sign in as a student to hand in work')
    const { taskId } = await ctx.params
    const body = (await req.json()) as { filename?: string; contentType?: string; bytes?: number }
    const { folder } = await prepareTaskUpload(taskRepository, taskId, session.user.id, dateInIst(new Date()))
    const signed = await requestUpload(getStorage(), {
      folder,
      filename: body.filename ?? 'file',
      contentType: body.contentType ?? '',
      declaredBytes: body.bytes ?? 0,
    })
    return NextResponse.json(signed)
  } catch (err) {
    return jsonError(err)
  }
}
