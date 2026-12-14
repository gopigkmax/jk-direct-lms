import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { saveMonthlyExam } from '@/modules/tasks/application/monthly-exam'
import { monthLabel } from '@/modules/tasks/domain/monthly-exam'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

/** Set up a month's current affairs exam, or change its dates and time limit. */
export async function POST(req: Request) {
  try {
    const session = await requirePermission('task:manage')
    const exam = await saveMonthlyExam(monthlyExamRepository, (await req.json()) as Record<string, unknown>)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'current_affairs.exam_saved', subjectKind: 'monthly_exam', subjectId: exam.id, summary: `Set the ${monthLabel(exam.month)} current affairs exam for ${exam.opensOn}` })
    return NextResponse.json({ id: exam.id }, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
