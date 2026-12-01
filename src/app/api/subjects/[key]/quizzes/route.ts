import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { createQuiz } from '@/modules/subjects/application/use-cases'

/** Staff start a new quiz on a subject (a draft until it has questions and is published). */
export async function POST(req: Request, ctx: { params: Promise<{ key: string }> }) {
  try {
    const session = await requirePermission('subject:manage')
    const { key } = await ctx.params
    const quiz = await createQuiz(subjectRepository, key, (await req.json()) as { title?: unknown })
    await recordActivity(activityRepository, { ...actorIds(session), action: 'subject_quiz.created', subjectKind: 'subject_quiz', subjectId: quiz.id, summary: `Created quiz “${quiz.title}” in ${key}` })
    return NextResponse.json(quiz, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
