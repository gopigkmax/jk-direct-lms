import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { removeStudent } from '@/modules/mentorship/application/use-cases'

/** Take a student off the programme (their results are kept). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; enrolmentId: string }> }) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id, enrolmentId } = await ctx.params
    await removeStudent(programmeRepository, id, enrolmentId)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'programme.student_removed',
      subjectKind: 'programme',
      subjectId: id,
      summary: 'Removed a student from a Smart Topics programme',
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
