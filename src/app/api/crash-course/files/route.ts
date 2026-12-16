import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { removeFile } from '@/modules/crash-course/application/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** Take back everything that was read from one uploaded file. */
export async function DELETE(req: Request) {
  try {
    const session = await requirePermission('task:manage')
    const { filename } = (await req.json()) as { filename?: string }
    const out = await removeFile(crashCourseRepository, filename ?? '')
    await recordActivity(activityRepository, { ...actorIds(session), action: 'crash_course.file_removed', subjectKind: 'crash_course', subjectId: 'main', summary: `Removed ${out.questions} crash course questions from ${filename}` })
    return NextResponse.json(out)
  } catch (err) {
    return jsonError(err)
  }
}
