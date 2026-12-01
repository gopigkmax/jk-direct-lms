import { NextResponse } from 'next/server'
import { realPerson, requireAccess } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import {
  parseBrowserSubscription,
  PushValidationError,
  saveSubscription,
} from '@/modules/push/infrastructure/push-delivery'

/** Bind this device's push subscription to the signed-in person. Idempotent. */
export async function POST(req: Request) {
  try {
    const session = await requireAccess()
    // The real person, never the one a super admin is viewing as — this device stays theirs.
    const appUserId = realPerson(session).user?.id
    if (!appUserId) throw new PushValidationError('Your account is not fully set up yet')
    const sub = parseBrowserSubscription(await req.json())
    await saveSubscription(appUserId, sub, req.headers.get('user-agent'))
    return NextResponse.json({ ok: true })
  } catch (e) {
    return jsonError(e)
  }
}
