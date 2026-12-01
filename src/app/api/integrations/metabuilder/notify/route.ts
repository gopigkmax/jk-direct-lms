// @public-route: server-to-server from MetaBuilder, authenticated by its HMAC signature
import { NextResponse } from 'next/server'
import { env } from '@/env'
import {
  MetaBuilderNotifyValidationError,
  notificationClickPath,
  parseMetaBuilderNotification,
  verifyMetaBuilderSignature,
} from '@/modules/push/domain/metabuilder-notify'
import { deliverToEmail } from '@/modules/push/infrastructure/push-delivery'
import { IntelNoteValidationError } from '@/modules/intel/domain/intel-notes'
import { receiveIntelPush } from '@/modules/intel/application/use-cases'
import { noteStore } from '@/modules/intel/infrastructure/prisma-note-store'

/** A ready note's push to the person who asked for it. */
async function buzzByEmail(email: string, push: { title: string; body: string; url: string; tag: string }) {
  const result = await deliverToEmail(email, { ...push, workRequestId: null })
  return result.delivered
}

/**
 * MetaBuilder hands this app a notification for someone using its chat; we push
 * it to their devices. Public in src/proxy.ts — the HMAC signature is the auth.
 * See src/modules/push/domain/metabuilder-notify.ts for the contract.
 *
 *   200 { delivered }  (0 = they haven't turned notifications on; fine)
 *   404               no active person with that email
 *   401               bad signature, stale timestamp, or no secret configured
 *   502               every device failed — MetaBuilder retries
 */
export async function POST(req: Request) {
  const rawBody = await req.text()
  const ok = verifyMetaBuilderSignature({
    secret: env.METABUILDER_NOTIFY_SECRET ?? '',
    timestamp: req.headers.get('x-metabuilder-timestamp'),
    signature: req.headers.get('x-metabuilder-signature'),
    rawBody,
    nowSeconds: Math.floor(Date.now() / 1000),
  })
  if (!ok) return NextResponse.json({ error: 'bad signature' }, { status: 401 })

  try {
    const json = JSON.parse(rawBody) as { event?: unknown }
    if (typeof json?.event === 'string' && json.event.startsWith('intel.')) {
      // A MetaBuilder Intelligence note for the mirror. Before the person lookup: a note
      // the agent made on its own has no owner, and nobody may be buzzed for it.
      const result = await receiveIntelPush(noteStore, buzzByEmail, json)
      return NextResponse.json({ ok: true, ...result })
    }
    const notification = parseMetaBuilderNotification(json)
    const result = await deliverToEmail(notification.recipientEmail, {
      title: notification.title,
      body: notification.body,
      url: notificationClickPath(notification),
      tag: notification.tag,
      workRequestId: notification.workRequestId,
    })
    if (!result.found) return NextResponse.json({ error: 'unknown person' }, { status: 404 })
    if (result.delivered === 0 && result.failed > 0) {
      return NextResponse.json({ error: 'delivery failed', ...result }, { status: 502 })
    }
    return NextResponse.json({ delivered: result.delivered, expired: result.expired })
  } catch (e) {
    if (e instanceof MetaBuilderNotifyValidationError || e instanceof IntelNoteValidationError || e instanceof SyntaxError) {
      return NextResponse.json({ error: e.message }, { status: 400 })
    }
    console.error('[metabuilder notify]', e)
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}
