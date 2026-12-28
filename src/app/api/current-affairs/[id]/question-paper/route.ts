import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { keepAliveJson } from '@/lib/keep-alive'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { confirmUpload } from '@/modules/storage/application/uploads'
import { importMonthlyQuestions } from '@/modules/tasks/application/monthly-exam'
import { readQuestionPaper } from '@/modules/exam-papers/application/question-paper'
import { aiQuestionPaperReader } from '@/modules/exam-papers/infrastructure/ai-paper-reader'
import { loadLlmFile } from '@/modules/mentorship/infrastructure/notes-files'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

// Reading a long paper can take a minute or two.
export const maxDuration = 300

/** Step 2: the paper is in the bucket. The AI copies its MCQs into the month's exam. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { key?: string; filename?: string; contentType?: string }
    const key = body.key ?? ''
    const contentType = body.contentType ?? ''
    // Minutes of silence would get the connection cut, so the answer is kept alive while the AI reads.
    return keepAliveJson(async () => {
      const out = await importMonthlyQuestions(monthlyExamRepository, id, key, async (target) => {
        const { bytes } = await confirmUpload(getStorage(), key, contentType)
        const file = await loadLlmFile({ storageKey: key, contentType, filename: body.filename ?? 'paper', bytes })
        return readQuestionPaper(aiQuestionPaperReader, file, target, session.user?.id ?? null)
      })
      await recordActivity(activityRepository, { ...actorIds(session), action: 'current_affairs.paper_read', subjectKind: 'monthly_exam', subjectId: id, summary: `Read ${out.added} current affairs questions from a paper` })
      return NextResponse.json(out, { status: 201 })
    }, jsonError)
  } catch (err) {
    return jsonError(err)
  }
}
