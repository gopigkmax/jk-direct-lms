import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { tickExam } from '@/modules/mentorship/application/use-cases'
import { MentorshipValidationError } from '@/modules/mentorship/domain/programme'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

/** A timed exam's heartbeat: seconds spent with the exam on screen. Leaving the page stops it, so the clock pauses. */
export async function POST(req: Request, ctx: { params: Promise<{ examId: string }> }) {
  try {
    const session = await requirePermission('smart-topic:view')
    const appUserId = session.user?.id
    if (!appUserId) throw new MentorshipValidationError('sign in as a student to take exams')
    const { examId } = await ctx.params
    const body = (await req.json().catch(() => ({}))) as { seconds?: unknown }
    return NextResponse.json(await tickExam(programmeRepository, appUserId, examId, body.seconds, todayInAppZone()))
  } catch (err) {
    return jsonError(err)
  }
}
