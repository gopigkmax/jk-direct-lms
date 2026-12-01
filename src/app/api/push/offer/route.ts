import { NextResponse } from 'next/server'
import { realPerson, requireAccess } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { shouldOfferPush } from '@/modules/push/application/offer'

/** Whether to prompt the signed-in person to turn notifications on. */
export async function GET() {
  try {
    const session = await requireAccess()
    return NextResponse.json({ offer: await shouldOfferPush(realPerson(session).email) })
  } catch (e) {
    return jsonError(e)
  }
}
