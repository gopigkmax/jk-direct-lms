import { APP_CONFIG } from '@/app-config'
import { SPLASH_MARK_POINTS } from '@/modules/pwa/ios-launch-screens'

/**
 * What the phone paints while the server is still working out who you are.
 *
 * iOS shows its launch image (public/ios-launch, made by
 * scripts/generate-pwa-assets.ts) only until the web view starts loading —
 * then plain white until the first HTML paints. And the first HTML would be the
 * whole page: the `(dashboard)` layout resolves the Clerk session and reads the
 * database before it renders, and nothing above it is sent until that returns.
 * So an installed app would open on the brand colour, flash white for as long
 * as that took, then show the app.
 *
 * This markup is in the FIRST chunk the server flushes, as the fallback of the
 * Suspense boundary in the root layout. A spinner in React could not do this
 * job: there is no page on the device yet, so there is nothing for React to be.
 * No JavaScript — the sweep is CSS (`.splash-sweep` in globals.css).
 *
 * The brand colour, like the launch image, the icon and the Android splash, so
 * opening the app is one continuous screen. The mark is centred on both axes at
 * the SAME width as in the launch image (SPLASH_MARK_POINTS) and nothing may
 * push it, so it does not move at the handover; the name and the sweep hang
 * beneath it, out of the centring.
 *
 * `fixed inset-0`, not a `100svh` box: in an installed iPhone app `svh` came out
 * shorter than the screen and left a white band. `data-splash` is what
 * globals.css keys on to hide the MetaBuilder chat launcher, which mounts
 * outside this boundary and would otherwise float over it.
 */
export function Splash() {
  return (
    <div
      className="fixed inset-0 flex items-center justify-center overflow-hidden"
      style={{ backgroundColor: APP_CONFIG.brandColor }}
      data-splash=""
      role="status"
      aria-label={`Opening ${APP_CONFIG.name}`}
    >
      {/* A plain <img>, not next/image: this must paint before anything else
          loads, and the optimiser would add a server round trip in front of it. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/mark.svg"
        alt=""
        width={SPLASH_MARK_POINTS}
        height={SPLASH_MARK_POINTS}
        fetchPriority="high"
        aria-hidden
      />

      {/* Below the mark, never centred with it — see the note above. */}
      <div className="absolute inset-x-0 top-1/2 mt-16 flex flex-col items-center gap-5 px-6">
        {/* The brand wordmark: bold capitals, the R and E together in gold. Don't restyle it. */}
        <span className="text-xl font-extrabold tracking-tight whitespace-nowrap text-white" aria-label={APP_CONFIG.name}>
          JK DI<span className="text-[#f2b705]">RE</span>CT
        </span>
        {/* Something moving, so a slow signal reads as loading rather than
            stuck. Quiet enough not to be the thing you look at. */}
        <span className="block h-0.5 w-28 overflow-hidden rounded-full bg-white/20" aria-hidden>
          <span className="splash-sweep block h-full w-1/3 rounded-full bg-white/80" />
        </span>
      </div>
    </div>
  )
}
