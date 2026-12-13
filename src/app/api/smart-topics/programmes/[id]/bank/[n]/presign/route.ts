import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { requestUpload } from '@/modules/storage/application/uploads'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { bankFolder, mixedBankFolder } from '@/modules/mentorship/application/use-cases'
import { MentorshipNotFoundError, MentorshipValidationError } from '@/modules/mentorship/domain/programme'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'

/** Step 1 of uploading a topic's question bank: sign a PUT straight to the bucket. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  try {
    await requirePermission('smart-topic:manage')
    const { id, n } = await ctx.params
    // 'mixed' = a file with questions from several topics, sorted after reading.
    const mixed = n === 'mixed'
    const dayNumber = Number(n)
    if (!mixed && (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > PROGRAMME_DAYS)) throw new MentorshipValidationError(`topic must be a day from 1 to ${PROGRAMME_DAYS}`)
    if (!(await programmeRepository.findProgramme(id))) throw new MentorshipNotFoundError('programme')
    const body = (await req.json()) as { filename?: string; contentType?: string; bytes?: number }
    const signed = await requestUpload(getStorage(), { folder: mixed ? mixedBankFolder(id) : bankFolder(id, dayNumber), filename: body.filename ?? 'questions', contentType: body.contentType ?? '', declaredBytes: body.bytes ?? 0 })
    return NextResponse.json(signed)
  } catch (err) {
    return jsonError(err)
  }
}
