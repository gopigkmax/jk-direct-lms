import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { splitQuestionBank } from '@/modules/mentorship/application/use-cases'

export const maxDuration = 120

/** Split the uploaded banks into the quick checks and exams (each question used once). */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id } = await ctx.params
    const out = await splitQuestionBank(programmeRepository, id)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'smart_topic.bank_split', subjectKind: 'programme', subjectId: id, summary: `Split the question bank: ${out.assigned} questions into ${out.days} quick checks and ${out.exams} exams` })
    return NextResponse.json(out)
  } catch (err) {
    return jsonError(err)
  }
}
