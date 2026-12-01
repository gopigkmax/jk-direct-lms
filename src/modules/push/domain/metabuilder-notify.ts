import { createHmac, timingSafeEqual } from 'node:crypto'
import { APP_CONFIG } from '@/app-config'

/**
 * MetaBuilder's notifications, delivered by this app.
 *
 * The MetaBuilder chat widget lives inside this app. A browser gives an app ONE
 * notification pipe — one service worker, one permission, one push subscription —
 * and that pipe is the app's, so MetaBuilder does not push to phones itself. It
 * POSTs a signed notification to /api/integrations/metabuilder/notify and this app
 * pushes it to that person's devices.
 *
 * MetaBuilder decides WHO: only the person who filed a change request, and only if
 * they can see the chat. This side only checks it really came from MetaBuilder and
 * finds the person by email.
 *
 * Going live, per app: MetaBuilder's owner tool `set_app_notifications(builder_id,
 * action=enable, url=https://<app>/api/integrations/metabuilder/notify)` mints the
 * secret ONCE → set it as METABUILDER_NOTIFY_SECRET (+ VAPID keys) → redeploy →
 * `action=test`. Do all of it in one sitting: a 401 is terminal on MetaBuilder's
 * side (no retry), so notifications sent in between are lost.
 *
 * The contract (MetaBuilder: backend/services/notifications/host_push.py):
 *   X-MetaBuilder-Timestamp: <unix seconds>
 *   X-MetaBuilder-Signature: sha256=<hex HMAC-SHA256(secret, "<timestamp>." + raw body)>
 *   body: { version, id, event, recipient_email, title, body, url, tag, work_request_id }
 */

/** A request older (or newer) than this is refused, so a captured one can't be replayed later. */
export const MAX_CLOCK_SKEW_SECONDS = 5 * 60

export class MetaBuilderNotifyValidationError extends Error {
  override name = 'MetaBuilderNotifyValidationError'
}

export function signatureFor(secret: string, timestamp: string, rawBody: string): string {
  const mac = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody, 'utf8')
  return `sha256=${mac.digest('hex')}`
}

/** Is this request signed with our secret, and recent? Constant-time on the signature. */
export function verifyMetaBuilderSignature(input: {
  secret: string
  timestamp: string | null
  signature: string | null
  rawBody: string
  nowSeconds: number
}): boolean {
  const { secret, timestamp, signature, rawBody, nowSeconds } = input
  if (!secret || !timestamp || !signature) return false
  if (!/^\d{1,12}$/.test(timestamp)) return false
  if (Math.abs(nowSeconds - Number(timestamp)) > MAX_CLOCK_SKEW_SECONDS) return false
  const expected = Buffer.from(signatureFor(secret, timestamp, rawBody))
  const given = Buffer.from(signature)
  return expected.length === given.length && timingSafeEqual(expected, given)
}

export interface MetaBuilderNotification {
  id: string
  event: string
  recipientEmail: string
  title: string
  body: string
  tag: string | null
  workRequestId: number | null
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export function parseMetaBuilderNotification(json: unknown): MetaBuilderNotification {
  if (typeof json !== 'object' || json === null) {
    throw new MetaBuilderNotifyValidationError('Expected a JSON object')
  }
  const record = json as Record<string, unknown>
  const recipientEmail = text(record.recipient_email, 320).toLowerCase()
  const title = text(record.title, 200)
  if (!recipientEmail.includes('@')) {
    throw new MetaBuilderNotifyValidationError('recipient_email is required')
  }
  if (!title) throw new MetaBuilderNotifyValidationError('title is required')
  const rawId = record.work_request_id
  const workRequestId =
    typeof rawId === 'number' && Number.isInteger(rawId) && rawId > 0 ? rawId : null
  return {
    id: text(record.id, 300),
    event: text(record.event, 100),
    recipientEmail,
    title,
    body: text(record.body, 500),
    tag: text(record.tag, 100) || null,
    workRequestId,
  }
}

/**
 * Where tapping it goes: `APP_CONFIG.notificationPath`, with the chat opened on
 * that request (the widget reads `?mb_ticket=` on load).
 *
 * Built here rather than taken from the payload. MetaBuilder's link points at the
 * site root, and a root that redirects (as most apps' do once signed in) drops
 * the query that tells the chat which request to open.
 */
export function notificationClickPath(
  notification: MetaBuilderNotification,
  path: string = APP_CONFIG.notificationPath,
): string {
  return notification.workRequestId ? `${path}?mb_ticket=${notification.workRequestId}` : path
}
