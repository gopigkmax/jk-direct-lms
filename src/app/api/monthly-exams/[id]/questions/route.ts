import { NextResponse, after } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { translateExamsInBackground } from '@/modules/tasks/infrastructure/background-translation'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { addMonthlyQuestion, clearMonthlyQuestions } from '@/modules/tasks/application/monthly-exam'
import { SUBJECT_NAME, monthLabel } from '@/modules/tasks/domain/monthly-exam'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

/** Add a question to a month's exam. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { text?: string; options?: string[]; correctIndex?: number; explanation?: string }
    await addMonthlyQuestion(monthlyExamRepository, id, body)
    after(() => translateExamsInBackground(session.user?.id ?? null))
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}

/** Remove every question (the wrong paper was uploaded), only before anyone has started. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id } = await ctx.params
    const { exam, removed } = await clearMonthlyQuestions(monthlyExamRepository, id)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'monthly_exam.questions_cleared', subjectKind: 'monthly_exam', subjectId: id, summary: `Removed all ${removed} questions from the ${monthLabel(exam.month)} ${SUBJECT_NAME[exam.subject].toLowerCase()} exam` })
    return NextResponse.json({ removed })
  } catch (err) {
    return jsonError(err)
  }
}
