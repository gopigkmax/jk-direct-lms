import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { fillExamFromBank } from '@/modules/mentorship/application/use-cases'

export const maxDuration = 60

/** Fill this exam from the question bank: only its own topics, weighted as the plan says. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string; examId: string }> }) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id, examId } = await ctx.params
    const out = await fillExamFromBank(programmeRepository, id, examId)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'smart_topic.exam_from_bank', subjectKind: 'programme', subjectId: id, summary: `Filled an exam from the question bank: ${out.added} questions` })
    return NextResponse.json(out)
  } catch (err) {
    return jsonError(err)
  }
}
