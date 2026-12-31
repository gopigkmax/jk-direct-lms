import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { keepAliveJson } from '@/lib/keep-alive'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { aiPaperReader, loadKeyText, loadPaperFile } from '@/modules/exam-papers/infrastructure/ai-paper-reader'
import { readQuestionsFromFile } from '@/modules/exam-papers/application/use-cases'

// Reading a full 100-question paper can take a minute or two.
export const maxDuration = 300

/** Staff: the AI copies the questions out of the paper's file and adds them, to check before publishing. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('exam-paper:manage')
    const { id } = await ctx.params
    // Minutes of silence would get the connection cut, so the answer is kept alive while the AI reads.
    return keepAliveJson(async () => {
      const out = await readQuestionsFromFile(examPaperRepository, aiPaperReader, loadPaperFile, loadKeyText, id, session.user?.id ?? null)
      await recordActivity(activityRepository, { ...actorIds(session), action: 'exam_paper.ai_read', subjectKind: 'exam_paper', subjectId: id, summary: `AI read ${out.added} questions from paper “${out.paper.title}”` })
      return NextResponse.json({ added: out.added, leftOut: out.leftOut }, { status: 201 })
    }, jsonError)
  } catch (err) {
    return jsonError(err)
  }
}
