import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { requestUpload } from '@/modules/storage/application/uploads'
import { ExamPaperNotFoundError, paperFolder } from '@/modules/exam-papers/domain/exam-papers'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'

/** Step 1 of uploading a paper's PDF or photo: sign a PUT straight to the bucket. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission('exam-paper:manage')
    const { id } = await ctx.params
    if (!(await examPaperRepository.findPaper(id))) throw new ExamPaperNotFoundError('paper')
    const body = (await req.json()) as { filename?: string; contentType?: string; bytes?: number }
    const signed = await requestUpload(getStorage(), { folder: paperFolder(id), filename: body.filename ?? 'paper', contentType: body.contentType ?? '', declaredBytes: body.bytes ?? 0 })
    return NextResponse.json(signed)
  } catch (err) {
    return jsonError(err)
  }
}
