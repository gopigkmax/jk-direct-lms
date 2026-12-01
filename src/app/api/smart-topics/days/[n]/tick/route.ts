import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { tickDay } from '@/modules/mentorship/application/use-cases'
import { MentorshipValidationError } from '@/modules/mentorship/domain/programme'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

/**
 * The reading clock's heartbeat: "I have actively read for about N more seconds". The browser only sends it
 * while the notes are on screen and the tab is in front, and the server never adds more than really elapsed.
 */
export async function POST(req: Request, ctx: { params: Promise<{ n: string }> }) {
  try {
    const session = await requirePermission('smart-topic:view')
    const appUserId = session.user?.id
    if (!appUserId) throw new MentorshipValidationError('sign in as a student')
    const { n } = await ctx.params
    const body = (await req.json()) as { seconds?: number }
    const total = await tickDay(programmeRepository, appUserId, Number(n), Number(body.seconds), todayInAppZone())
    return NextResponse.json({ activeSeconds: total })
  } catch (err) {
    return jsonError(err)
  }
}
