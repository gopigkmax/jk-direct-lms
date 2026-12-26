'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Compass, Download, Share, X } from 'lucide-react'
import {
  detectPlatform,
  getInstallPrompt,
  isStandalone,
  runInstallPrompt,
  shouldShowNudge,
  snoozeNudge,
  subscribeToInstallPrompt,
} from '@/modules/pwa/install-prompt'
import { APP_CONFIG } from '@/app-config'
import { BottomBanner, bannerActionClass } from './bottom-banner'
import { pushOffer, type PushOffer } from '@/modules/push/client/push-client'
import { NotificationNudge } from './notification-nudge'
import { StudentPushPrompt } from './student-push-prompt'

/**
 * The small "add this to your home screen" hint.
 *
 * Deliberately a headline, one supporting line and a single action. It
 * interrupts someone who opened the app to get something done, so it has to be
 * readable and dismissable at a glance and must never grow into a screen of
 * instructions — those live at /install, one tap away.
 *
 * Three shapes, because the platforms genuinely differ:
 *
 *   Android/desktop Chrome  we hold a real install prompt → "Install" does it.
 *   iOS Safari              no API exists → "Show me how" teaches the Share flow.
 *   iOS, other browser      Chrome/Instagram/etc. can't install at all → tell
 *                           them to reopen in Safari first.
 *
 * Unlike the update banner this one is not sticky: "Not now" snoozes it for a
 * week and it comes back, indefinitely, until the app is actually installed or
 * the guide's "don't show this again" is used. Installing is a convenience, not
 * a requirement, so nagging without an exit would be the wrong trade.
 */

/**
 * Long enough that the screen the person opened the app for has rendered and
 * been looked at. A banner that animates in over a half-painted task list
 * reads as an ad; the same banner four seconds later reads as a tip.
 */
const DEFAULT_DELAY_MS = 4000

/**
 * Per-platform wording and mark.
 *
 * Split into a title and a supporting line rather than one sentence: on a phone
 * a single sentence wraps into the narrow column beside the icon and the
 * banner starts to look broken rather than helpful. The title alone has to be
 * enough to decide on.
 */
const COPY = {
  'browser-prompt': {
    Icon: Download,
    title: `Install ${APP_CONFIG.shortName}`,
    body: 'Opens like an app, no browser bar.',
    action: 'Install',
  },
  'ios-safari': {
    Icon: Share,
    title: `Add ${APP_CONFIG.shortName} to your home screen`,
    body: 'One tap to open, no address to type.',
    action: 'Show me how',
  },
  'ios-other-browser': {
    Icon: Compass,
    title: 'Open this in Safari',
    body: 'Only Safari can add it to your home screen.',
    action: 'Show me how',
  },
} as const

export function InstallNudge({ delayMs = DEFAULT_DELAY_MS }: { delayMs?: number }) {
  const pathname = usePathname()
  const installPrompt = useSyncExternalStore(
    subscribeToInstallPrompt,
    getInstallPrompt,
    // Server snapshot: there is no held prompt during a render on the server,
    // and returning anything else would hydrate a banner that then vanishes.
    () => null,
  )
  // Starts false on the server AND on the first client render, which is what
  // makes it safe to read the browser below: nothing past this gate runs until
  // the timer has fired, which can only happen after hydration.
  const [waited, setWaited] = useState(false)
  const [snoozed, setSnoozed] = useState(false)
  // Who is this? Students get the notifications card instead of these hints (undefined = not answered yet).
  const [offer, setOffer] = useState<PushOffer>()

  useEffect(() => {
    let live = true
    const timer = window.setTimeout(() => setWaited(true), delayMs)
    void pushOffer().then((answer) => {
      if (live) setOffer(answer)
    })
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [delayMs])

  if (!waited || !offer) return null
  // Its own iPhone version says "add to home screen", so a student never needs the install hint as well.
  if (offer.student) return <StudentPushPrompt name={offer.name} />
  if (snoozed) return null
  // Already installed — this is the launched app, or the tab that installed it.
  // Nothing to install; the slot goes to the notifications prompt (which only
  // shows for people who can see the MetaBuilder chat).
  if (isStandalone()) return <NotificationNudge />
  // The guide says all of this already, at length.
  if (pathname === '/install') return null
  if (!shouldShowNudge()) return <NotificationNudge />

  const maxTouchPoints = window.navigator.maxTouchPoints ?? 0
  const platform = detectPlatform({
    userAgent: window.navigator.userAgent,
    maxTouchPoints,
    hasInstallPrompt: installPrompt !== null,
  })
  if (platform === 'unsupported') return <NotificationNudge />
  // Desktop Chrome fires beforeinstallprompt too, so without this everyone
  // at an office laptop would be told weekly to put the app on their "home
  // screen". This is a phone and tablet feature. The guide's own Install button
  // stays available everywhere, for anyone who does want the desktop app.
  if (platform === 'browser-prompt' && maxTouchPoints === 0) return <NotificationNudge />

  const onSnooze = () => {
    snoozeNudge()
    setSnoozed(true)
  }

  const { Icon, title, body, action } = COPY[platform]

  return (
    <BottomBanner>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
          <Icon className="size-4 text-primary" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug text-pretty">{title}</p>
          {/* text-pretty so a line that does wrap cannot leave one orphan word
              on its own line, which is most of what makes a banner like this
              read as broken. */}
          <p className="mt-1 text-[13px] leading-snug text-pretty text-muted-foreground">{body}</p>
        </div>

        {/* Pulled into the card's own padding so the icon reads as sitting in
            the corner rather than floating an extra gap in from it. */}
        <button
          type="button"
          aria-label="Not now"
          title="Not now"
          onClick={onSnooze}
          className="-mr-1.5 -mt-1.5 shrink-0 rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>

      {platform === 'browser-prompt' ? (
        <button
          type="button"
          onClick={() => {
            // The outcome needs no handling here: accepting fires
            // `appinstalled`, which retires the hint, and declining leaves the
            // snooze untouched so it returns on the next visit.
            void runInstallPrompt()
          }}
          className={bannerActionClass}
        >
          {action}
        </button>
      ) : (
        <Link href="/install" className={bannerActionClass}>
          {action}
        </Link>
      )}
    </BottomBanner>
  )
}
