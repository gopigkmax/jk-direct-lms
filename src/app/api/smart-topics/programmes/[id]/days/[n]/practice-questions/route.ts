import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { keepAliveJson } from '@/lib/keep-alive'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { findNotesEnd, loadLlmFile } from '@/modules/mentorship/infrastructure/notes-files'
import { importNotesQuestions } from '@/modules/mentorship/application/use-cases'
import { QuestionPaperValidationError, readQuestionPaper } from '@/modules/exam-papers/application/question-paper'
import { aiQuestionPaperReader } from '@/modules/exam-papers/infrastructure/ai-paper-reader'

export const maxDuration = 300

/** The practice questions printed after a day's notes join the topic's bank, where they wait for approval. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id, n } = await ctx.params
    // Minutes of silence would get the connection cut, so the answer is kept alive while the AI reads.
    return keepAliveJson(async () => {
      const out = await importNotesQuestions(programmeRepository, findNotesEnd, id, Number(n), async (file, target) => {
        try {
          return await readQuestionPaper(aiQuestionPaperReader, await loadLlmFile(file), target, session.user?.id ?? null)
        } catch (err) {
          // Reading the same notes again finds only questions the bank already holds: nothing to add, not a fault.
          if (err instanceof QuestionPaperValidationError && err.allSkipped) return { questions: [] }
          // The logs keep why a day could not be read; the screen shows it too.
          console.warn(`[smart-topics] practice questions of day ${n} not read:`, err instanceof Error ? err.message : err)
          if (err instanceof QuestionPaperValidationError && err.message.startsWith('no multiple-choice')) {
            throw new QuestionPaperValidationError('no multiple-choice questions were found in the notes')
          }
          throw err
        }
      })
      if (out.added > 0) {
        await recordActivity(activityRepository, { ...actorIds(session), action: 'smart_topic.bank_read', subjectKind: 'programme', subjectId: id, summary: `Added ${out.added} practice questions from the day ${n} notes to the question bank, waiting for approval` })
      }
      return NextResponse.json(out, { status: 201 })
    }, jsonError)
  } catch (err) {
    return jsonError(err)
  }
}
