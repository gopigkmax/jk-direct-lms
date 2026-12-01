import { NextResponse } from 'next/server'
import { requirePermission, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { fetchObjectBytes, renderPage } from '@/modules/mentorship/infrastructure/notes-files'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { authoriseTaskFile } from '@/modules/tasks/application/use-cases'
import { TaskNotFoundError } from '@/modules/tasks/domain/task'

/** One page of a handed-in file as a JPEG: the student's own, or any for staff. */
export async function GET(_req: Request, ctx: { params: Promise<{ fileId: string; n: string }> }) {
  try {
    const session = await requirePermission('task:view')
    const { fileId, n } = await ctx.params
    const file = await authoriseTaskFile(taskRepository, fileId, { appUserId: session.user?.id ?? null, canManage: sessionCan(session, 'task:manage') })
    const bytes = await fetchObjectBytes(file.storageKey)
    const jpeg = bytes ? await renderPage(bytes, file.contentType, file.filename, Number(n)) : null
    if (!jpeg) throw new TaskNotFoundError('page')
    return new NextResponse(new Uint8Array(jpeg), {
      headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=600', 'content-disposition': 'inline' },
    })
  } catch (err) {
    return jsonError(err)
  }
}
