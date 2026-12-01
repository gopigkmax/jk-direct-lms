import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { createProgramme } from '@/modules/mentorship/application/use-cases'

export async function POST(req: Request) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const body = (await req.json()) as { title?: string; targetExam?: string; description?: string }
    const programme = await createProgramme(programmeRepository, body)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'programme.created',
      subjectKind: 'programme',
      subjectId: programme.id,
      summary: `Created Smart Topics programme “${programme.title}”`,
    })
    return NextResponse.json(programme, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
