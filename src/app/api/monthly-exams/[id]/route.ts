import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { publishMonthlyExam, updateMonthlyExam } from '@/modules/tasks/application/monthly-exam'
import { SUBJECT_NAME, monthLabel } from '@/modules/tasks/domain/monthly-exam'
import { dateInIst } from '@/modules/tasks/domain/task'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

/** Change a monthly exam: `{ published }` opens it to students or takes it back; else its dates and time limit. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as Record<string, unknown>
    const opening = typeof body.published === 'boolean' ? body.published : null
    const exam = opening === null ? await updateMonthlyExam(monthlyExamRepository, id, body) : await publishMonthlyExam(monthlyExamRepository, id, opening, dateInIst(new Date()))
    const name = `the ${monthLabel(exam.month)} ${SUBJECT_NAME[exam.subject].toLowerCase()} exam`
    const [action, summary] = opening === null ? ['monthly_exam.saved', `Changed the settings of ${name}`] : opening ? ['monthly_exam.opened', `Opened ${name} to students`] : ['monthly_exam.closed', `Closed ${name} to students`]
    await recordActivity(activityRepository, { ...actorIds(session), action, subjectKind: 'monthly_exam', subjectId: id, summary })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
