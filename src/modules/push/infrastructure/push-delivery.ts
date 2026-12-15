import 'server-only'
import webpush from 'web-push'
import { env } from '@/env'
import { prisma } from '@/lib/db'

/**
 * Devices and delivery for Web Push.
 *
 * The browser owns each subscription (it was made against VAPID_PUBLIC_KEY); a row
 * only records whose device it is. Delivery encrypts per device and prunes the
 * ones the push service says are gone.
 */

/** A day: past that, "your request is live" is old news and the email has done it. */
const TTL_SECONDS = 24 * 60 * 60

export interface PushPayload {
  title: string
  body: string
  /** Same-origin path to open when tapped. */
  url: string
  /** Same tag = the newer notification replaces the older one on the device. */
  tag?: string | null
  /** Lets an already-open tab open the chat on the request without reloading. */
  workRequestId?: number | null
  /** Same-origin picture shown beside the text (falls back to the app icon). */
  icon?: string | null
  /** False = a repeat under the same tag replaces the first silently. */
  renotify?: boolean
}

export interface BrowserSubscription {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export class PushValidationError extends Error {
  override name = 'PushValidationError'
}

export function pushConfigured(): boolean {
  return Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY)
}

export function vapidPublicKey(): string | null {
  return pushConfigured() ? env.VAPID_PUBLIC_KEY! : null
}

export function parseBrowserSubscription(json: unknown): BrowserSubscription {
  const record = (json ?? {}) as Record<string, unknown>
  const keys = (record.keys ?? {}) as Record<string, unknown>
  const endpoint = typeof record.endpoint === 'string' ? record.endpoint : ''
  if (!endpoint.startsWith('https://') || endpoint.length > 2000) {
    throw new PushValidationError('Not a push subscription')
  }
  if (typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string') {
    throw new PushValidationError('Not a push subscription')
  }
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }
}

/**
 * Bind this device to this person. An endpoint is one browser profile, so if
 * somebody else signs in on the same phone the device follows them.
 */
export async function saveSubscription(
  appUserId: string,
  sub: BrowserSubscription,
  userAgent: string | null,
): Promise<void> {
  const data = {
    appUserId,
    p256dh: sub.keys.p256dh,
    auth: sub.keys.auth,
    userAgent: userAgent?.slice(0, 500) ?? null,
  }
  await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: { endpoint: sub.endpoint, ...data },
    update: data,
  })
}

/** Owner-scoped: you can only turn off your own device. */
export async function removeSubscription(appUserId: string, endpoint: string): Promise<void> {
  await prisma.pushSubscription.deleteMany({ where: { appUserId, endpoint } })
}

export interface DeliveryResult {
  /** No active person with this email. */
  found: boolean
  delivered: number
  expired: number
  failed: number
}

export async function deliverToEmail(email: string, payload: PushPayload): Promise<DeliveryResult> {
  const user = await prisma.appUser.findFirst({
    where: { email: email.trim().toLowerCase(), status: 'active' },
    select: { id: true, pushSubscriptions: true },
  })
  return sendToDevices(user, payload, TTL_SECONDS)
}

/** Daily reminders go to a person by id, and expire fast: "wake up" at noon is noise. */
export async function deliverToUser(appUserId: string, payload: PushPayload, ttlSeconds = REMINDER_TTL_SECONDS): Promise<DeliveryResult> {
  const user = await prisma.appUser.findFirst({
    where: { id: appUserId, status: 'active' },
    select: { id: true, pushSubscriptions: true },
  })
  return sendToDevices(user, payload, ttlSeconds)
}

/** Three hours: a phone that was off overnight skips the morning nudge. */
const REMINDER_TTL_SECONDS = 3 * 60 * 60

async function sendToDevices(
  user: { id: string; pushSubscriptions: { id: string; endpoint: string; p256dh: string; auth: string }[] } | null,
  payload: PushPayload,
  ttlSeconds: number,
): Promise<DeliveryResult> {
  const result: DeliveryResult = { found: Boolean(user), delivered: 0, expired: 0, failed: 0 }
  if (!user || user.pushSubscriptions.length === 0 || !pushConfigured()) return result

  const data = JSON.stringify(payload)
  const options = {
    TTL: ttlSeconds,
    vapidDetails: {
      subject: env.VAPID_SUBJECT,
      publicKey: env.VAPID_PUBLIC_KEY!,
      privateKey: env.VAPID_PRIVATE_KEY!,
    },
  }
  await Promise.all(
    user.pushSubscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          data,
          options,
        )
        result.delivered += 1
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) {
          result.expired += 1
          await prisma.pushSubscription.deleteMany({ where: { id: sub.id } })
        } else {
          result.failed += 1
          console.warn('[push] delivery failed', status ?? (err as Error).message)
        }
      }
    }),
  )
  return result
}

/** Are the VAPID keys present and well-formed? Does not contact any push service. */
export function vapidCheck(): { configured: boolean; valid: boolean } {
  if (!pushConfigured()) return { configured: false, valid: false }
  try {
    webpush.generateRequestDetails(
      { endpoint: 'https://push.example.invalid/x', keys: { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' } },
      '{}',
      { vapidDetails: { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY!, privateKey: env.VAPID_PRIVATE_KEY! } },
    )
    return { configured: true, valid: true }
  } catch {
    return { configured: true, valid: false }
  }
}
