import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { updatesRepository } from '@/modules/updates/infrastructure/prisma-updates-repository'
import { addExamDate } from '@/modules/updates/application/use-cases'
import { dateInIst } from '@/modules/tasks/domain/task'

/** Add a date to the exam calendar (the nearest one is everyone's "next exam"). */
export async function POST(req: Request) {
  try {
    const session = await requirePermission('update:manage')
    const exam = await addExamDate(updatesRepository, (await req.json()) as Record<string, unknown>, dateInIst(new Date()), session.user?.id ?? null)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'exam_date.added',
      subjectKind: 'exam_date',
      subjectId: exam.id,
      summary: `Added ${exam.title}${exam.place ? ` (${exam.place})` : ''} on ${exam.examOn} to the exam calendar`,
    })
    return NextResponse.json(exam, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
