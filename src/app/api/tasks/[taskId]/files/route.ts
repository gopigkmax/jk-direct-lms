import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { confirmUpload } from '@/modules/storage/application/uploads'
import { countPages, fetchObjectBytes } from '@/modules/mentorship/infrastructure/notes-files'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { registerTaskFile } from '@/modules/tasks/application/use-cases'
import { TaskValidationError, dateInIst } from '@/modules/tasks/domain/task'

/** Step 2: the bytes arrived; check them, count the pages, attach the file to the student's paper. */
export async function POST(req: Request, ctx: { params: Promise<{ taskId: string }> }) {
  try {
    const session = await requirePermission('task:view')
    if (!session.user?.id) throw new TaskValidationError('sign in as a student to hand in work')
    const { taskId } = await ctx.params
    const body = (await req.json()) as { key?: string; filename?: string; contentType?: string }
    if (!body.key) throw new TaskValidationError('the file is missing')
    // Only ever touch an object in this student's own folder for this task.
    if (!body.key.startsWith(`tasks/${taskId}/${session.user.id}/`)) throw new TaskValidationError('that upload does not belong here')
    const filename = body.filename ?? 'file'
    const contentType = body.contentType ?? ''
    const { bytes } = await confirmUpload(getStorage(), body.key, contentType)
    const stored = await fetchObjectBytes(body.key)
    const pageCount = stored ? await countPages(stored, contentType, filename) : 1
    const file = await registerTaskFile(taskRepository, taskId, session.user.id, { storageKey: body.key, filename, contentType, bytes, pageCount }, dateInIst(new Date()))
    return NextResponse.json(file, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
