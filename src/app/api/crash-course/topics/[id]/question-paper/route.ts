import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { confirmUpload } from '@/modules/storage/application/uploads'
import { importQuestions } from '@/modules/crash-course/application/crash-course'
import { readQuestionPaper } from '@/modules/exam-papers/application/question-paper'
import { aiQuestionPaperReader } from '@/modules/exam-papers/infrastructure/ai-paper-reader'
import { loadLlmFile } from '@/modules/mentorship/infrastructure/notes-files'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

// Reading a long paper can take a minute or two.
export const maxDuration = 300

/** Step 2: the paper is in the bucket. The AI copies its MCQs into the topic, then the file is deleted: nothing is kept. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { key?: string; filename?: string; contentType?: string }
    const key = body.key ?? ''
    const contentType = body.contentType ?? ''
    try {
      const out = await importQuestions(crashCourseRepository, id, key, async (target) => {
        const { bytes } = await confirmUpload(getStorage(), key, contentType)
        const file = await loadLlmFile({ storageKey: key, contentType, filename: body.filename ?? 'paper', bytes })
        return readQuestionPaper(aiQuestionPaperReader, file, target, session.user?.id ?? null)
      })
      await recordActivity(activityRepository, { ...actorIds(session), action: 'crash_course.paper_read', subjectKind: 'crash_topic', subjectId: id, summary: `Read ${out.added} crash course questions from a paper` })
      return NextResponse.json(out, { status: 201 })
    } finally {
      // The questions are in the database; the uploaded file is no longer needed.
      if (key.startsWith(`crash-course/${id}/`)) await getStorage().deleteObject(key).catch(() => undefined)
    }
  } catch (err) {
    return jsonError(err)
  }
}
