import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { requestUpload } from '@/modules/storage/application/uploads'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { examPaperFolder } from '@/modules/mentorship/application/use-cases'
import { MentorshipNotFoundError } from '@/modules/mentorship/domain/programme'

/** Step 1 of uploading a question paper for a Smart Topics exam: sign a PUT straight to the bucket. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string; examId: string }> }) {
  try {
    await requirePermission('smart-topic:manage')
    const { id, examId } = await ctx.params
    const exam = await programmeRepository.findExam(examId)
    if (!exam || exam.programmeId !== id) throw new MentorshipNotFoundError('exam')
    const body = (await req.json()) as { filename?: string; contentType?: string; bytes?: number }
    const signed = await requestUpload(getStorage(), { folder: examPaperFolder(id, examId), filename: body.filename ?? 'paper', contentType: body.contentType ?? '', declaredBytes: body.bytes ?? 0 })
    return NextResponse.json(signed)
  } catch (err) {
    return jsonError(err)
  }
}
