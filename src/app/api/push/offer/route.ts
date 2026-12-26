import { NextResponse } from 'next/server'
import { realPerson, requireAccess, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { shouldOfferPush } from '@/modules/push/application/offer'
import { firstName } from '@/modules/push/domain/reminders'

/** Whether to prompt the signed-in person to turn notifications on, and whether they are a student (who is asked every visit, by name). */
export async function GET() {
  try {
    const session = await requireAccess()
    const me = realPerson(session)
    // The device is the real person's. Only a super admin can be viewing as someone else, and they get the staff reminders.
    const hasReminders = Boolean(session.actor) || sessionCan(session, 'smart-topic:view') || sessionCan(session, 'task:view')
    const offer = await shouldOfferPush(me.email, hasReminders)
    const student = offer && hasReminders && !session.actor && !sessionCan(session, 'smart-topic:manage')
    return NextResponse.json({ offer, student, name: student ? firstName(me.user?.name) : null })
  } catch (e) {
    return jsonError(e)
  }
}
