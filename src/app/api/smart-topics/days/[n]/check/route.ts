import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { submitDayCheck } from '@/modules/mentorship/application/use-cases'
import { MentorshipValidationError } from '@/modules/mentorship/domain/programme'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

/** Submit the day's quick check. 3 of 5 finishes the day; retakes are fine. */
export async function POST(req: Request, ctx: { params: Promise<{ n: string }> }) {
  try {
    const session = await requirePermission('smart-topic:view')
    const appUserId = session.user?.id
    if (!appUserId) throw new MentorshipValidationError('sign in as a student')
    const { n } = await ctx.params
    const body = (await req.json()) as { answers?: unknown }
    const result = await submitDayCheck(programmeRepository, appUserId, Number(n), body.answers, todayInAppZone())
    return NextResponse.json(result)
  } catch (err) {
    return jsonError(err)
  }
}
