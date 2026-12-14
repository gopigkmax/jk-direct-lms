import { NextResponse } from 'next/server'
import { requirePermission, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { startMonthlyExam } from '@/modules/tasks/application/monthly-exam'
import { TaskValidationError } from '@/modules/tasks/domain/task'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

/** Start the monthly exam: the timer runs from now. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:view')
    // Staff set the exam: one of them starting it would lock its questions for nothing.
    if (!session.user?.id || sessionCan(session, 'task:manage')) throw new TaskValidationError('sign in as a student to sit the exam')
    const { id } = await ctx.params
    await startMonthlyExam(monthlyExamRepository, id, session.user.id, new Date())
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
