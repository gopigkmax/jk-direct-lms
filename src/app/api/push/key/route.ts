import { NextResponse } from 'next/server'
import { requireAccess } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { vapidPublicKey } from '@/modules/push/infrastructure/push-delivery'

/** The public half of the VAPID pair a browser subscribes against. Null = push is off here. */
export async function GET() {
  try {
    await requireAccess()
    return NextResponse.json({ publicKey: vapidPublicKey() })
  } catch (e) {
    return jsonError(e)
  }
}
