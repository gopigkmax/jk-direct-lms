import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { saveCourse } from '@/modules/crash-course/application/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** The director's switch and banner words: show or hide the crash course, heading, line under it, exam date. */
export async function PATCH(req: Request) {
  try {
    const session = await requirePermission('task:manage')
    const body = (await req.json()) as { enabled?: boolean; heading?: string; subtitle?: string | null; examOn?: string | null }
    const next = await saveCourse(crashCourseRepository, body)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: body.enabled === undefined ? 'crash_course.updated' : next.enabled ? 'crash_course.shown' : 'crash_course.hidden',
      subjectKind: 'crash_course',
      subjectId: 'main',
      summary: body.enabled === undefined ? 'Changed the crash course banner' : next.enabled ? 'Showed the crash course on Home' : 'Hid the crash course from Home',
    })
    return NextResponse.json(next)
  } catch (err) {
    return jsonError(err)
  }
}
