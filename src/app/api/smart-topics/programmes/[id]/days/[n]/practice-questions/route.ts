import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { findNotesEnd, loadLlmFile } from '@/modules/mentorship/infrastructure/notes-files'
import { importNotesQuestions } from '@/modules/mentorship/application/use-cases'
import { readQuestionPaper } from '@/modules/exam-papers/application/question-paper'
import { aiQuestionPaperReader } from '@/modules/exam-papers/infrastructure/ai-paper-reader'

export const maxDuration = 300

/** The practice questions printed after a day's notes join the topic's bank, where they wait for approval. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id, n } = await ctx.params
    const out = await importNotesQuestions(programmeRepository, findNotesEnd, id, Number(n), async (file, target) =>
      readQuestionPaper(aiQuestionPaperReader, await loadLlmFile(file), target, session.user?.id ?? null),
    )
    if (out.added > 0) {
      await recordActivity(activityRepository, { ...actorIds(session), action: 'smart_topic.bank_read', subjectKind: 'programme', subjectId: id, summary: `Added ${out.added} practice questions from the day ${n} notes to the question bank, waiting for approval` })
    }
    return NextResponse.json(out, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
