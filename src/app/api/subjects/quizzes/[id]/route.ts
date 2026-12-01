import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { deleteQuiz, updateQuiz } from '@/modules/subjects/application/use-cases'

type Ctx = { params: Promise<{ id: string }> }

/** Rename, publish or unpublish a quiz. */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const session = await requirePermission('subject:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { title?: unknown; published?: unknown }
    const quiz = await updateQuiz(subjectRepository, id, body)
    if (typeof body.published === 'boolean') {
      await recordActivity(activityRepository, {
        ...actorIds(session),
        action: body.published ? 'subject_quiz.published' : 'subject_quiz.unpublished',
        subjectKind: 'subject_quiz',
        subjectId: quiz.id,
        summary: `${body.published ? 'Published' : 'Unpublished'} quiz “${quiz.title}”`,
      })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}

/** Remove a quiz with its questions and everyone's attempts. */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const session = await requirePermission('subject:manage')
    const { id } = await ctx.params
    const quiz = await deleteQuiz(subjectRepository, id)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'subject_quiz.deleted', subjectKind: 'subject_quiz', subjectId: quiz.id, summary: `Deleted quiz “${quiz.title}”` })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
