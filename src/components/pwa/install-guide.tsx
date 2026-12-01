'use client'

import { useState, useSyncExternalStore } from 'react'
import { Check, Compass, Download, MoreVertical, Share, SquarePlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { APP_CONFIG } from '@/app-config'
import { useHydrated } from './use-hydrated'
import {
  detectPlatform,
  getInstallPrompt,
  isNudgeDismissedForever,
  isStandalone,
  resetNudge,
  runInstallPrompt,
  subscribeToInstallPrompt,
  dismissNudgeForever,
  type InstallPlatform,
} from '@/modules/pwa/install-prompt'

/**
 * The long answer to "how do I get this on my phone".
 *
 * Every step is written for someone holding the phone, not for someone who
 * knows what a PWA is: the words name what is on the screen ("the square with
 * an arrow coming out of it"), because that is how the share icon is actually
 * found. Nothing here is illustrated yet — screenshots of the real iOS share
 * sheet need a real iPhone, and a drawn approximation is worse than a named
 * icon, because it teaches the wrong picture.
 *
 * It leads with "opened from a message?" for a reason. Links arrive in
 * WhatsApp, and WhatsApp opens them in an in-app browser that reports itself as
 * plain Safari while having no Add to Home Screen item in its share sheet. It
 * cannot be detected, so it cannot be handled by branching — it has to be the
 * first thing the page says.
 */

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
        {n}
      </span>
      <span className="pt-0.5 text-sm leading-relaxed">{children}</span>
    </li>
  )
}

/** Names an on-screen control by its picture as well as its label. */
function IconName({ icon: Icon, children }: { icon: typeof Share; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-muted px-1.5 py-0.5 font-medium">
      <Icon className="size-3.5" aria-hidden />
      {children}
    </span>
  )
}

function IosSteps() {
  return (
    <ol className="space-y-3">
      <Step n={1}>
        Tap <IconName icon={Share}>Share</IconName> at the bottom of Safari — the square with an
        arrow pointing up out of it. On an iPad it is at the top right instead.
      </Step>
      <Step n={2}>
        Scroll the grey list down past AirDrop, Copy and Add to Favourites. It is further than you
        expect.
      </Step>
      <Step n={3}>
        Tap <IconName icon={SquarePlus}>Add to Home Screen</IconName>.
      </Step>
      <Step n={4}>Tap Add, top right. {APP_CONFIG.shortName} appears on your home screen like any other app.</Step>
    </ol>
  )
}

function AndroidSteps() {
  return (
    <ol className="space-y-3">
      <Step n={1}>
        Tap <IconName icon={MoreVertical}>⋮</IconName> — the three dots at the top right of Chrome.
      </Step>
      <Step n={2}>
        Tap <IconName icon={Download}>Install app</IconName>, or &ldquo;Add to Home screen&rdquo; on
        older versions of Chrome.
      </Step>
      <Step n={3}>Confirm. {APP_CONFIG.shortName} appears in your app drawer and on your home screen.</Step>
    </ol>
  )
}

export function InstallGuide() {
  // Subscribed to for the same reason the hint is: Chrome can hand over the
  // install prompt at any moment, and when it does this page should stop
  // teaching menus and offer the button instead.
  const installPrompt = useSyncExternalStore(subscribeToInstallPrompt, getInstallPrompt, () => null)

  // Everything below reads the browser — the user agent, `display-mode`,
  // localStorage — none of which exists during a server render. `useHydrated`
  // is the gate; past it these are plain reads at render time rather than
  // copies kept in state, so they cannot drift out of date.
  const mounted = useHydrated()

  // The two things a click on this page can change, and only those. `null`
  // means "nobody has pressed anything, go and look".
  const [installedByUs, setInstalledByUs] = useState(false)
  const [hintOffOverride, setHintOffOverride] = useState<boolean | null>(null)
  // Said inline rather than in a toast: the app has no toaster, and the answer
  // belongs next to the button that was pressed.
  const [promptWithdrawn, setPromptWithdrawn] = useState(false)

  const installed = mounted && (installedByUs || isStandalone())
  const hintOff = hintOffOverride ?? (mounted ? isNudgeDismissedForever() : false)
  const platform: InstallPlatform = mounted
    ? detectPlatform({
        userAgent: window.navigator.userAgent,
        maxTouchPoints: window.navigator.maxTouchPoints ?? 0,
        hasInstallPrompt: installPrompt !== null,
      })
    : 'unsupported'

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Add {APP_CONFIG.shortName} to your home screen</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          It opens in one tap with no address to type, fills the whole screen with no browser bar,
          and keeps you signed in. It is the same app either way — this only changes how you get to
          it.
        </p>
      </div>

      {mounted && installed ? (
        <div className="flex items-start gap-3 rounded-xl border bg-primary/5 p-4">
          <Check className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div className="space-y-1">
            <p className="text-sm font-semibold">You are already running the installed app</p>
            <p className="text-sm text-muted-foreground">Nothing to do. This is it.</p>
          </div>
        </div>
      ) : null}

      {/* First, and unconditional, because the browser it warns about is the
          one that lies about which browser it is. */}
      <div className="rounded-xl border border-dashed p-4">
        <p className="text-sm font-semibold">Opened this from a WhatsApp message?</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          WhatsApp shows web pages in its own small browser, which cannot add anything to a home
          screen — and it looks exactly like Safari, so the app cannot warn you on its own. Tap the
          three dots at the top right and choose <span className="font-medium">Open in Safari</span>{' '}
          (or Open in Chrome on Android) first, then follow the steps below.
        </p>
      </div>

      {mounted && platform === 'browser-prompt' ? (
        <div className="space-y-3 rounded-xl border p-4">
          <div>
            <p className="text-sm font-semibold">Your browser can do this for you</p>
            <p className="mt-1 text-sm text-muted-foreground">One tap, no menus.</p>
          </div>
          <Button
            onClick={() => {
              void runInstallPrompt().then((outcome) => {
                if (outcome === 'accepted') setInstalledByUs(true)
                setPromptWithdrawn(outcome === 'unavailable')
              })
            }}
          >
            <Download className="size-4" />
            Install {APP_CONFIG.shortName}
          </Button>
        </div>
      ) : null}

      {mounted && promptWithdrawn && platform !== 'browser-prompt' ? (
        <p role="status" className="text-sm text-muted-foreground">
          Your browser withdrew the install offer. Use the steps below instead.
        </p>
      ) : null}

      {mounted && platform === 'ios-other-browser' ? (
        <div className="flex items-start gap-3 rounded-xl border p-4">
          <Compass className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div className="space-y-1">
            <p className="text-sm font-semibold">Open this page in Safari first</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              On an iPhone or iPad only Safari can add an app to the home screen — Chrome, Firefox
              and the browsers inside Instagram and WhatsApp cannot, however they are set up. Copy
              the address, open Safari, paste it, then come back to these steps.
            </p>
          </div>
        </div>
      ) : null}

      {/* Both sets, always. Someone reads this on a laptop to talk a colleague
          through it on a phone at least as often as they read it on the phone. */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">On iPhone and iPad (Safari)</h2>
        <IosSteps />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">On Android (Chrome)</h2>
        <AndroidSteps />
      </section>

      <section className="space-y-3 border-t pt-6">
        <h2 className="text-sm font-semibold">The reminder</h2>
        <p className="text-sm text-muted-foreground">
          {hintOff
            ? 'The hint at the bottom of the screen is switched off. You can turn it back on here.'
            : 'A small hint appears at the bottom of the screen now and then until the app is installed.'}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            if (hintOff) {
              resetNudge()
              setHintOffOverride(false)
            } else {
              dismissNudgeForever()
              setHintOffOverride(true)
            }
          }}
        >
          {hintOff ? 'Show the hint again' : "Don't show the hint again"}
        </Button>
      </section>
    </div>
  )
}
