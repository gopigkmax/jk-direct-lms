import { NextResponse } from 'next/server'
import { realPerson, requireAccess } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { PushValidationError, removeSubscription } from '@/modules/push/infrastructure/push-delivery'

/** Turn notifications off for this device. Only ever your own. */
export async function POST(req: Request) {
  try {
    const session = await requireAccess()
    // The real person, never the one a super admin is viewing as — this device stays theirs.
    const appUserId = realPerson(session).user?.id
    if (!appUserId) throw new PushValidationError('Your account is not fully set up yet')
    const { endpoint } = (await req.json()) as { endpoint?: unknown }
    if (typeof endpoint !== 'string' || !endpoint) throw new PushValidationError('endpoint is required')
    await removeSubscription(appUserId, endpoint)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return jsonError(e)
  }
}
