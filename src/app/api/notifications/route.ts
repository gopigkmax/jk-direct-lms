import { NextResponse } from 'next/server'
import { requireAccess, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getReminders } from '@/modules/mentorship/application/reminders'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

/** The notifications bell: this person's reminders right now (Smart Topics only, for now). */
export async function GET() {
  try {
    const session = await requireAccess()
    if (!sessionCan(session, 'smart-topic:view')) return NextResponse.json({ items: [] })
    const items = await getReminders(programmeRepository, { appUserId: session.user?.id ?? null, canManage: sessionCan(session, 'smart-topic:manage') }, todayInAppZone())
    return NextResponse.json({ items }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return jsonError(e)
  }
}
