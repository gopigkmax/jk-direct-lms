import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { enrolStudent } from '@/modules/mentorship/application/use-cases'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

/** Put a student on the programme; their Day 1 is the day after they join. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { email?: string; joinedOn?: string }
    const enrolment = await enrolStudent(programmeRepository, id, body, todayInAppZone())
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'programme.student_enrolled',
      subjectKind: 'programme',
      subjectId: id,
      summary: `Enrolled a student; Day 1 is ${enrolment.startsOn}`,
    })
    return NextResponse.json(enrolment, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
