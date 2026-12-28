import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { saveCourse } from '@/modules/advanced-topics/application/advanced-topics'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'

/** The director's settings: show or hide Advanced Topics, and the line under its name. */
export async function PATCH(req: Request) {
  try {
    const session = await requirePermission('advanced-topic:manage')
    const body = (await req.json()) as { enabled?: boolean; subtitle?: string | null }
    const next = await saveCourse(advancedTopicsRepository, body)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: body.enabled === undefined ? 'advanced_topics.updated' : next.enabled ? 'advanced_topics.shown' : 'advanced_topics.hidden',
      subjectKind: 'advanced_topics',
      subjectId: 'main',
      summary: body.enabled === undefined ? 'Changed the line under Advanced Topics' : next.enabled ? 'Showed Advanced Topics to students' : 'Hid Advanced Topics from students',
    })
    return NextResponse.json(next)
  } catch (err) {
    return jsonError(err)
  }
}
