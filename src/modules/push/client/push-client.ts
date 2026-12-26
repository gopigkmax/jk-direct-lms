import { APP_CONFIG } from '@/app-config'
import { isIosDevice, isStandalone } from '@/modules/pwa/install-prompt'

/**
 * Turning notifications on and off for this device (browser side).
 *
 * The browser owns the subscription (`pushManager.subscribe` against our VAPID
 * public key); the server only records whose device it is. Three platform facts
 * shape this:
 *
 *   - iPhone/iPad allow web push only in the INSTALLED app (iOS 16.4+). A Safari
 *     tab has no PushManager at all, so the offer there is "install first".
 *   - `Notification.requestPermission()` must run from a tap, so `enablePush` is
 *     only ever called from a button's click handler.
 *   - "denied" can't be re-asked from the page; only browser/OS settings undo it.
 */

export type PushSupport = 'supported' | 'install-first' | 'unsupported'

export function pushSupport(win: Window = window): PushSupport {
  const hasApis = 'serviceWorker' in win.navigator && 'PushManager' in win && 'Notification' in win
  const ios = isIosDevice(win.navigator.userAgent, win.navigator.maxTouchPoints ?? 0)
  if (ios && !isStandalone(win)) return 'install-first'
  return hasApis ? 'supported' : 'unsupported'
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

/** The VAPID public key arrives base64url; `subscribe` wants the raw bytes. */
export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded =
    value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(new ArrayBuffer(binary.length))
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function post(path: string, body: unknown): Promise<void> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${path} answered ${res.status}`)
}

async function publicKey(): Promise<string | null> {
  const res = await fetch('/api/push/key')
  if (!res.ok) return null
  const { publicKey } = (await res.json()) as { publicKey: string | null }
  return publicKey
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'supported') return null
  try {
    // The worker is registered in production only; `ready` never settles in dev.
    const reg = await navigator.serviceWorker.getRegistration()
    return (await reg?.pushManager.getSubscription()) ?? null
  } catch {
    return null
  }
}

export type EnableResult = 'enabled' | 'denied' | 'dismissed' | 'unavailable'

/** Ask, subscribe, tell the server. MUST be called from a click handler. */
export async function enablePush(): Promise<EnableResult> {
  if (pushSupport() !== 'supported') return 'unavailable'
  const permission = await Notification.requestPermission()
  if (permission === 'denied') return 'denied'
  if (permission !== 'granted') return 'dismissed'
  const key = await publicKey()
  const reg = await navigator.serviceWorker.getRegistration()
  if (!key || !reg) return 'unavailable'
  const keyBytes = base64UrlToBytes(key)
  let subscription = await reg.pushManager.getSubscription()
  // A subscription made with another key (keys rotated) can't be sent to; replace it.
  const existingKey = subscription?.options.applicationServerKey
  if (subscription && existingKey && !sameBytes(new Uint8Array(existingKey), keyBytes)) {
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ??= await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes,
  })
  await post('/api/push/subscriptions', subscription.toJSON())
  return 'enabled'
}

export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription()
  if (!subscription) return
  // Server first: if it fails the device still holds a working subscription and
  // the switch honestly stays "on" rather than claiming off while pushes arrive.
  await post('/api/push/subscriptions/remove', { endpoint: subscription.endpoint })
  await subscription.unsubscribe()
}

/**
 * Re-tell the server about this device once per load. Covers someone else signing
 * in on this phone (the device follows the person now using it) and the server
 * having pruned a subscription the browser still holds. Idempotent.
 */
export async function syncPushSubscription(): Promise<void> {
  if (notificationPermission() !== 'granted') return
  const subscription = await currentSubscription()
  if (!subscription) return
  await post('/api/push/subscriptions', subscription.toJSON()).catch(() => undefined)
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

/* -------------------------------------------------------------------------- */
/* The "turn on notifications" prompt                                           */
/* -------------------------------------------------------------------------- */

const NUDGE_KEY = `${APP_CONFIG.storageKey}.push-nudge`

/** "Not now" is a fortnight: a more personal ask than installing (a week). */
export const PUSH_NUDGE_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000

export function pushNudgeSnoozed(now: number = Date.now()): boolean {
  try {
    const until = Number(window.localStorage.getItem(NUDGE_KEY))
    return Number.isFinite(until) && now < until
  } catch {
    return false
  }
}

export function snoozePushNudge(now: number = Date.now()): void {
  try {
    window.localStorage.setItem(NUDGE_KEY, String(now + PUSH_NUDGE_SNOOZE_MS))
  } catch {
    // The prompt coming back early is harmless.
  }
}

export interface PushOffer {
  /** Has this person anything to be notified about? */
  offer: boolean
  /** A student: they get the card that stays until notifications are on. */
  student: boolean
  /** Their first name. */
  name: string | null
}

export async function pushOffer(): Promise<PushOffer> {
  try {
    const res = await fetch('/api/push/offer')
    const answer = res.ok ? ((await res.json()) as Partial<PushOffer>) : {}
    return { offer: Boolean(answer.offer), student: Boolean(answer.student), name: answer.name || null }
  } catch {
    return { offer: false, student: false, name: null }
  }
}

/** Ask the server whether this person has anything to be notified about. */
export async function pushOffered(): Promise<boolean> {
  return (await pushOffer()).offer
}

export type PromptKind = 'ask' | 'blocked' | 'install'

/** Which version of the student's card this device needs; null = notifications are on, or can't work here. */
export function promptKind(d: { support: PushSupport; permission: NotificationPermission | 'unsupported'; subscribed: boolean }): PromptKind | null {
  if (d.support === 'install-first') return 'install'
  if (d.support === 'unsupported') return null
  if (d.permission === 'denied') return 'blocked'
  return d.permission === 'granted' && d.subscribed ? null : 'ask'
}
