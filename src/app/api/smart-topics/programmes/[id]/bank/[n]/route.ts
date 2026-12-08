import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { confirmUpload } from '@/modules/storage/application/uploads'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { clearSpareBank, importBankQuestions } from '@/modules/mentorship/application/use-cases'
import { loadPaperSource } from '@/modules/mentorship/infrastructure/notes-files'
import { readQuestionPaper } from '@/modules/exam-papers/application/question-paper'
import { aiQuestionPaperReader } from '@/modules/exam-papers/infrastructure/ai-paper-reader'

// Reading 150 questions can take a minute or two.
export const maxDuration = 300

/** Step 2: the file is in the bucket. The AI copies its MCQs into the topic's bank as spares. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id, n } = await ctx.params
    const dayNumber = Number(n)
    const body = (await req.json()) as { key?: string; filename?: string; contentType?: string }
    const key = body.key ?? ''
    const contentType = body.contentType ?? ''
    const filename = body.filename ?? 'questions'
    const out = await importBankQuestions(programmeRepository, id, dayNumber, key, async (target) => {
      const { bytes } = await confirmUpload(getStorage(), key, contentType)
      const source = await loadPaperSource({ storageKey: key, contentType, filename, bytes })
      return readQuestionPaper(aiQuestionPaperReader, source, target, session.user?.id ?? null)
    })
    await recordActivity(activityRepository, { ...actorIds(session), action: 'smart_topic.bank_read', subjectKind: 'programme', subjectId: id, summary: `Added ${out.added} questions to the day ${dayNumber} question bank` })
    return NextResponse.json(out, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}

/** Clear a topic's SPARE questions (a wrong upload); questions already placed stay. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id, n } = await ctx.params
    const out = await clearSpareBank(programmeRepository, id, Number(n))
    await recordActivity(activityRepository, { ...actorIds(session), action: 'smart_topic.bank_cleared', subjectKind: 'programme', subjectId: id, summary: `Cleared ${out.removed} spare questions from the day ${n} question bank` })
    return NextResponse.json(out)
  } catch (err) {
    return jsonError(err)
  }
}
