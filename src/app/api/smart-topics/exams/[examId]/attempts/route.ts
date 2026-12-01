import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { submitExam } from '@/modules/mentorship/application/use-cases'
import { MentorshipValidationError } from '@/modules/mentorship/domain/programme'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

/** A student submits an open exam (one attempt); marks and the answer key come back. */
export async function POST(req: Request, ctx: { params: Promise<{ examId: string }> }) {
  try {
    const session = await requirePermission('smart-topic:view')
    const appUserId = session.user?.id
    if (!appUserId) throw new MentorshipValidationError('sign in as a student to take exams')
    const { examId } = await ctx.params
    const body = (await req.json()) as { answers?: unknown }
    const result = await submitExam(programmeRepository, appUserId, examId, body.answers, todayInAppZone())
    return NextResponse.json(result, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
