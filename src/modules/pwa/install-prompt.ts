/**
 * Everything the "add this app to your home screen" hint needs in order to
 * decide whether to appear, and what to say when it does.
 *
 * The app has been installable since the manifest and service worker shipped,
 * but nothing in it ever said so. On Android that is merely wasteful; on iOS it
 * is fatal, because Safari gives a web page no way to offer or trigger an
 * install. The only route is Share → scroll → Add to Home Screen, and nobody
 * discovers that by accident — least of all someone who was handed a URL.
 *
 * Two different problems, therefore two different answers:
 *
 *   - Chrome/Edge fire `beforeinstallprompt`. Calling preventDefault() on it
 *     suppresses the browser's own (heuristic, unreliable, often absent)
 *     install chip and hands us the event to fire at a moment of our choosing.
 *     That makes Android a genuine one-tap install.
 *   - iOS has no such event and never will. All we can do is teach — hence the
 *     hint points at /install rather than pretending to install anything.
 *
 * The detection helpers are pure and take their inputs as arguments so they can
 * be tested against real user-agent strings. There is no way to emulate iOS
 * Safari in a test runner, so a UA table is the only honest test.
 */

import { APP_CONFIG } from '@/app-config'

/** Not in lib.dom — Chrome-only, and still not in the standard. */
export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * Which story to tell this visitor.
 *
 * `browser-prompt` is deliberately not called "android": it means "this browser
 * has offered us a real install prompt", which is also true of desktop Chrome.
 */
export type InstallPlatform =
  | 'browser-prompt' // Chrome/Edge — we hold a real install prompt
  | 'ios-safari' // Share → Add to Home Screen
  | 'ios-other-browser' // iOS, but not Safari — they must switch first
  | 'unsupported' // nothing useful to say

// Chrome, Firefox, Edge and Opera on iOS, plus the in-app browsers people most
// often arrive in. All of them are WebKit underneath, and none of them offers a
// working "Add to Home Screen" — the user has to reopen the page in Safari.
//
// NOTE: WhatsApp is deliberately absent, because it CANNOT be detected. It opens
// links in SFSafariViewController, which reports itself as plain Safari and is
// indistinguishable from it here — while having no Add to Home Screen item in
// its share sheet. That is why /install leads with "opened from a message?"
// instead of relying on this list.
const IOS_NON_SAFARI = /CriOS|FxiOS|EdgiOS|OPiOS|Instagram|FBAN|FBAV|LinkedInApp|Line\//

export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPad|iPhone|iPod/.test(userAgent)) return true
  // An iPad on iPadOS 13+ sends a desktop Safari user-agent, and iPads are
  // common work devices — this branch is not an edge case. The touch
  // points are what give it away: no real Mac reports more than one.
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1
}

export function isIosSafari(userAgent: string, maxTouchPoints: number): boolean {
  return isIosDevice(userAgent, maxTouchPoints) && !IOS_NON_SAFARI.test(userAgent)
}

export function detectPlatform({
  userAgent,
  maxTouchPoints,
  hasInstallPrompt,
}: {
  userAgent: string
  maxTouchPoints: number
  hasInstallPrompt: boolean
}): InstallPlatform {
  // A held prompt outranks everything: if the browser has offered to install the
  // app, nothing we could say about the platform is more useful than the button.
  if (hasInstallPrompt) return 'browser-prompt'
  if (isIosDevice(userAgent, maxTouchPoints)) {
    return isIosSafari(userAgent, maxTouchPoints) ? 'ios-safari' : 'ios-other-browser'
  }
  return 'unsupported'
}

/**
 * Is this page already running as an installed app?
 *
 * Two mechanisms because the two platforms disagree: iOS sets the non-standard
 * `navigator.standalone`, everyone else answers the display-mode media query.
 * Both are checked, and the media query is guarded, because a test runner and a
 * server render ship no `matchMedia`.
 */
export function isStandalone(win: Window = window): boolean {
  const nav = win.navigator as Navigator & { standalone?: boolean }
  if (nav.standalone === true) return true
  if (typeof win.matchMedia !== 'function') return false
  return win.matchMedia('(display-mode: standalone)').matches
}

/* -------------------------------------------------------------------------- */
/* When to show it again                                                       */
/* -------------------------------------------------------------------------- */

const STORAGE_KEY = `${APP_CONFIG.storageKey}.install-nudge`

/** "Not now" buys a week of quiet, and then we ask again. */
export const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000

type NudgeState = {
  /** Set by "don't show this again", and by a successful install. */
  dismissedForever?: boolean
  snoozedUntil?: number
}

/**
 * localStorage throws outright in some privacy configurations rather than
 * returning null, and a hint is never worth breaking the app over — so every
 * access is wrapped and a failure just means "show it", which is the harmless
 * direction to be wrong in.
 */
function readNudgeState(): NudgeState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as NudgeState) : {}
  } catch {
    return {}
  }
}

function writeNudgeState(state: NudgeState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Nothing to do and nothing worth reporting: the hint reappearing is a far
    // smaller problem than an exception on a screen someone is trying to use.
  }
}

export function shouldShowNudge(now: number = Date.now()): boolean {
  const state = readNudgeState()
  if (state.dismissedForever) return false
  if (typeof state.snoozedUntil === 'number' && now < state.snoozedUntil) return false
  return true
}

export function snoozeNudge(now: number = Date.now()): void {
  writeNudgeState({ ...readNudgeState(), snoozedUntil: now + SNOOZE_MS })
}

export function dismissNudgeForever(): void {
  writeNudgeState({ ...readNudgeState(), dismissedForever: true })
}

/** Exposed for the guide page, so "show me the hint again" is possible. */
export function resetNudge(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // See writeNudgeState.
  }
}

export function isNudgeDismissedForever(): boolean {
  return readNudgeState().dismissedForever === true
}

/* -------------------------------------------------------------------------- */
/* The browser's own install prompt                                            */
/* -------------------------------------------------------------------------- */

/**
 * `beforeinstallprompt` fires early in page load and is NOT replayed, so a
 * listener added when React hydrates is routinely too late. The event is
 * therefore caught by a tiny inline script in the root layout (see
 * `src/components/pwa/install-prompt-capture.tsx`), which parks it on `window`
 * and announces it on this event. This module is the only place that
 * interprets any of it.
 */
// Must match the literals in src/components/pwa/install-prompt-capture.tsx.
const GLOBAL_KEY = '__appInstallPrompt'
export const INSTALL_PROMPT_EVENT = 'app:installprompt'

declare global {
  interface Window {
    [GLOBAL_KEY]?: BeforeInstallPromptEvent | null
  }
}

const subscribers = new Set<() => void>()

function notify(): void {
  for (const fn of subscribers) fn()
}

/** Stable reference, so it is safe as a `useSyncExternalStore` snapshot. */
export function getInstallPrompt(): BeforeInstallPromptEvent | null {
  if (typeof window === 'undefined') return null
  return window[GLOBAL_KEY] ?? null
}

/**
 * The tab that installed the app is still not standalone, so `appinstalled` is
 * the only signal that stops the hint asking someone to install an app they
 * have just installed. It is handled here rather than in the capture script so
 * that all of the decision-making lives in one module.
 */
function onAppInstalled(): void {
  dismissNudgeForever()
  notify()
}

export function subscribeToInstallPrompt(onChange: () => void): () => void {
  subscribers.add(onChange)
  if (subscribers.size === 1 && typeof window !== 'undefined') {
    window.addEventListener(INSTALL_PROMPT_EVENT, notify)
    window.addEventListener('appinstalled', onAppInstalled)
  }
  return () => {
    subscribers.delete(onChange)
    if (subscribers.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener(INSTALL_PROMPT_EVENT, notify)
      window.removeEventListener('appinstalled', onAppInstalled)
    }
  }
}

/**
 * Fire the held prompt. Single-use: once shown the event is spent, so it is
 * cleared either way and a fresh one arrives from the browser if it still wants
 * to offer an install.
 *
 * Accepting fires `appinstalled`, which is where the hint is retired — the tab
 * that did the installing is STILL not standalone, so without that the hint
 * would be back on the next visit, asking someone to install an app they have
 * just installed.
 */
export async function runInstallPrompt(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = getInstallPrompt()
  if (!event) return 'unavailable'
  window[GLOBAL_KEY] = null
  notify()
  try {
    await event.prompt()
    const { outcome } = await event.userChoice
    if (outcome === 'accepted') dismissNudgeForever()
    return outcome
  } catch {
    return 'unavailable'
  }
}
