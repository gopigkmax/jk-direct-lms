import { NextResponse, after } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { translateExamsInBackground } from '@/modules/tasks/infrastructure/background-translation'
import { keepAliveJson } from '@/lib/keep-alive'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { confirmUpload } from '@/modules/storage/application/uploads'
import { readMonthlyPaper, saveMonthlyPaper } from '@/modules/tasks/application/monthly-exam'
import { SUBJECT_NAME, monthLabel } from '@/modules/tasks/domain/monthly-exam'
import { readQuestionPaper } from '@/modules/exam-papers/application/question-paper'
import { aiQuestionPaperReader } from '@/modules/exam-papers/infrastructure/ai-paper-reader'
import { loadPaperSource } from '@/modules/mentorship/infrastructure/notes-files'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

// Reading a long paper can take a minute or two.
export const maxDuration = 300

/** Step 2: the paper is in the bucket. The AI copies its MCQs out for the director to check; nothing is saved yet. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { key?: string; filename?: string; contentType?: string }
    const key = body.key ?? ''
    const contentType = body.contentType ?? ''
    // Minutes of silence would get the connection cut, so the answer is kept alive while the AI reads.
    return keepAliveJson(async () => {
      const out = await readMonthlyPaper(monthlyExamRepository, id, key, async (target) => {
        const { bytes } = await confirmUpload(getStorage(), key, contentType)
        const source = await loadPaperSource({ storageKey: key, contentType, filename: body.filename ?? 'paper', bytes })
        return readQuestionPaper(aiQuestionPaperReader, source, { ...target, keepOpen: true }, session.user?.id ?? null)
      })
      return NextResponse.json({ questions: out.questions, skipped: out.skipped, leftOut: out.leftOut })
    }, jsonError)
  } catch (err) {
    return jsonError(err)
  }
}

/** Step 3: Save. The questions as the director left them go into the exam. */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { key?: string; filename?: string; questions?: unknown }
    const out = await saveMonthlyPaper(monthlyExamRepository, id, body.key ?? '', body.questions)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'monthly_exam.paper_read', subjectKind: 'monthly_exam', subjectId: id, summary: `Saved ${out.added} questions from a paper into the ${monthLabel(out.exam.month)} ${SUBJECT_NAME[out.exam.subject].toLowerCase()} exam` })
    after(() => translateExamsInBackground(session.user?.id ?? null))
    return NextResponse.json({ added: out.added, leftOut: out.leftOut }, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
