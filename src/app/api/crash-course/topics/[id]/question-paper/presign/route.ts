import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { requestUpload } from '@/modules/storage/application/uploads'
import { crashPaperFolder } from '@/modules/crash-course/application/crash-course'
import { CrashCourseNotFoundError } from '@/modules/crash-course/domain/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** Step 1 of uploading a question paper for a topic: sign a PUT straight to the bucket. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission('task:manage')
    const { id } = await ctx.params
    if (!(await crashCourseRepository.findTopic(id))) throw new CrashCourseNotFoundError('topic')
    const body = (await req.json()) as { filename?: string; contentType?: string; bytes?: number }
    const signed = await requestUpload(getStorage(), { folder: crashPaperFolder(id), filename: body.filename ?? 'file', contentType: body.contentType ?? '', declaredBytes: body.bytes ?? 0 })
    return NextResponse.json(signed)
  } catch (err) {
    return jsonError(err)
  }
}
