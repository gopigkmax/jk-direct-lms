import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { addPaper } from '@/modules/exam-papers/application/use-cases'

/** Staff: add a previous year paper (a draft) to an exam, making the exam on its first paper. */
export async function POST(req: Request) {
  try {
    const session = await requirePermission('exam-paper:manage')
    const body = (await req.json()) as { examName?: unknown; year?: unknown; title?: unknown; source?: unknown }
    const { exam, paper } = await addPaper(examPaperRepository, body, session.user?.id ?? null, new Date().getFullYear())
    await recordActivity(activityRepository, { ...actorIds(session), action: 'exam_paper.added', subjectKind: 'exam_paper', subjectId: paper.id, summary: `Added paper “${paper.title}” to ${exam.name}` })
    return NextResponse.json({ id: paper.id, examKey: exam.key }, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
