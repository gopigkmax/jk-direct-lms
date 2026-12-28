import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { keepAliveJson } from '@/lib/keep-alive'
import { getStorage } from '@/modules/storage/application/storage'
import { confirmUpload } from '@/modules/storage/application/uploads'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { importExamQuestions } from '@/modules/tasks/application/use-cases'
import { readQuestionPaper } from '@/modules/exam-papers/application/question-paper'
import { aiQuestionPaperReader } from '@/modules/exam-papers/infrastructure/ai-paper-reader'
import { loadLlmFile } from '@/modules/mentorship/infrastructure/notes-files'

// Reading a long paper can take a minute or two.
export const maxDuration = 300

/** Step 2: the paper is in the bucket. The AI copies its MCQs into the weekly exam. */
export async function POST(req: Request, ctx: { params: Promise<{ taskId: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { taskId } = await ctx.params
    const body = (await req.json()) as { key?: string; filename?: string; contentType?: string }
    const key = body.key ?? ''
    const contentType = body.contentType ?? ''
    const filename = body.filename ?? 'paper'
    // Minutes of silence would get the connection cut, so the answer is kept alive while the AI reads.
    return keepAliveJson(async () => {
      const out = await importExamQuestions(taskRepository, taskId, { storageKey: key, filename }, async (target) => {
        const { bytes } = await confirmUpload(getStorage(), key, contentType)
        const file = await loadLlmFile({ storageKey: key, contentType, filename, bytes })
        return readQuestionPaper(aiQuestionPaperReader, file, target, session.user?.id ?? null)
      })
      await recordActivity(activityRepository, { ...actorIds(session), action: 'task.exam_paper_read', subjectKind: 'weekly_task', subjectId: taskId, summary: `Read ${out.added} questions from a paper into “${out.task.title}”` })
      return NextResponse.json({ added: out.added, skipped: out.skipped, leftOut: out.leftOut }, { status: 201 })
    }, jsonError)
  } catch (err) {
    return jsonError(err)
  }
}
