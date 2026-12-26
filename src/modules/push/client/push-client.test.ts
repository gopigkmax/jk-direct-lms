import { describe, expect, it } from 'vitest'
import { base64UrlToBytes, promptKind, pushSupport } from './push-client'

function fakeWindow({ ua, standalone = false, apis = true }: { ua: string; standalone?: boolean; apis?: boolean }) {
  const win: Record<string, unknown> = {
    navigator: { userAgent: ua, maxTouchPoints: 5, standalone, ...(apis ? { serviceWorker: {} } : {}) },
    matchMedia: () => ({ matches: standalone }),
  }
  if (apis) {
    win.PushManager = function PushManager() {}
    win.Notification = function Notification() {}
  }
  return win as unknown as Window
}

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36'

describe('pushSupport', () => {
  it('asks an iPhone in Safari to install first', () => {
    expect(pushSupport(fakeWindow({ ua: IPHONE, apis: false }))).toBe('install-first')
  })
  it('lets the installed iPhone app turn it on', () => {
    expect(pushSupport(fakeWindow({ ua: IPHONE, standalone: true }))).toBe('supported')
  })
  it('works in an Android browser tab', () => {
    expect(pushSupport(fakeWindow({ ua: ANDROID }))).toBe('supported')
  })
  it('says so when the browser has no push', () => {
    expect(pushSupport(fakeWindow({ ua: ANDROID, apis: false }))).toBe('unsupported')
  })
})

describe('base64UrlToBytes', () => {
  it('decodes unpadded base64url', () => {
    expect(Array.from(base64UrlToBytes('_-8'))).toEqual([255, 239])
  })
})

describe('push prompt snooze', () => {
  it('stays quiet for a fortnight after "Not now"', async () => {
    const store = new Map<string, string>()
    ;(globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    }
    const { pushNudgeSnoozed, snoozePushNudge, PUSH_NUDGE_SNOOZE_MS } = await import('./push-client')
    const now = 1_000_000
    expect(pushNudgeSnoozed(now)).toBe(false)
    snoozePushNudge(now)
    expect(pushNudgeSnoozed(now + PUSH_NUDGE_SNOOZE_MS - 1)).toBe(true)
    expect(pushNudgeSnoozed(now + PUSH_NUDGE_SNOOZE_MS)).toBe(false)
    delete (globalThis as { window?: unknown }).window
  })
})

describe('promptKind', () => {
  it('asks until this device is really subscribed', () => {
    expect(promptKind({ support: 'supported', permission: 'default', subscribed: false })).toBe('ask')
    expect(promptKind({ support: 'supported', permission: 'granted', subscribed: false })).toBe('ask')
    expect(promptKind({ support: 'supported', permission: 'granted', subscribed: true })).toBeNull()
  })
  it('explains a block, and an iPhone that needs the app installed first', () => {
    expect(promptKind({ support: 'supported', permission: 'denied', subscribed: false })).toBe('blocked')
    expect(promptKind({ support: 'install-first', permission: 'unsupported', subscribed: false })).toBe('install')
  })
  it('stays away where notifications cannot work', () => {
    expect(promptKind({ support: 'unsupported', permission: 'unsupported', subscribed: false })).toBeNull()
  })
})
