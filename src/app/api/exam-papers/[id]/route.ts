import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { deletePaper, updatePaper } from '@/modules/exam-papers/application/use-cases'

/** Staff: edit a paper's details or time limit, or publish / unpublish it. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('exam-paper:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { year?: unknown; title?: unknown; source?: unknown; published?: unknown; durationMinutes?: unknown }
    const paper = await updatePaper(examPaperRepository, id, body, new Date().getFullYear())
    if (typeof body.published === 'boolean') {
      await recordActivity(activityRepository, {
        ...actorIds(session),
        action: body.published ? 'exam_paper.published' : 'exam_paper.unpublished',
        subjectKind: 'exam_paper',
        subjectId: id,
        summary: `${body.published ? 'Published' : 'Unpublished'} paper “${paper.title}”`,
      })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}

/** Staff: remove a paper and its questions (students' past scores stay). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('exam-paper:manage')
    const { id } = await ctx.params
    const paper = await deletePaper(examPaperRepository, id)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'exam_paper.deleted', subjectKind: 'exam_paper', subjectId: id, summary: `Deleted paper “${paper.title}”` })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
