import { NextResponse } from 'next/server'
import { requirePermission, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { submitMonthlyExam } from '@/modules/tasks/application/monthly-exam'
import { TaskValidationError } from '@/modules/tasks/domain/task'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

/** Hand in the monthly exam (one attempt). Answers back with the marks and the answer key. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:view')
    // Staff set the exam: one of them starting it would lock its questions for nothing.
    if (!session.user?.id || sessionCan(session, 'task:manage')) throw new TaskValidationError('sign in as a student to sit the exam')
    const { id } = await ctx.params
    const body = (await req.json()) as { answers?: unknown }
    return NextResponse.json(await submitMonthlyExam(monthlyExamRepository, id, session.user.id, body.answers, new Date()), { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
