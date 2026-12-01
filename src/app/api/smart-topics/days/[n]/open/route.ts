import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { startDay } from '@/modules/mentorship/application/use-cases'
import { MentorshipValidationError } from '@/modules/mentorship/domain/programme'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

/** The student opened the day's notes: starts the study clock (only the first time counts). */
export async function POST(_req: Request, ctx: { params: Promise<{ n: string }> }) {
  try {
    const session = await requirePermission('smart-topic:view')
    const appUserId = session.user?.id
    if (!appUserId) throw new MentorshipValidationError('sign in as a student')
    const { n } = await ctx.params
    await startDay(programmeRepository, appUserId, Number(n), todayInAppZone())
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
