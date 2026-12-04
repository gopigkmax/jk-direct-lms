import { APP_CONFIG } from '@/app-config'

/**
 * What the phone paints while the server is still working out who you are.
 *
 * iOS shows its launch image (public/ios-launch, made by
 * scripts/generate-pwa-assets.ts) only until the web view starts loading —
 * then plain white until the first HTML paints. And the first HTML would be the
 * whole page: the `(dashboard)` layout resolves the Clerk session and reads the
 * database before it renders, and nothing above it is sent until that returns.
 *
 * This markup is in the FIRST chunk the server flushes, as the fallback of the
 * Suspense boundary in the root layout. A spinner in React could not do this
 * job: there is no page on the device yet, so there is nothing for React to be.
 * No JavaScript — the gold sheen is CSS (`.jk-word` / `.jk-shine` in globals.css),
 * the same screen as the opening intro (./intro.tsx), so the two read as one.
 *
 * `fixed inset-0`, not a `100svh` box: in an installed iPhone app `svh` came out
 * shorter than the screen and left a white band. `data-splash` is what
 * globals.css keys on to hide the MetaBuilder chat launcher, which mounts
 * outside this boundary and would otherwise float over it.
 */
export function Splash() {
  return (
    <div
      className="jk-night fixed inset-0 flex flex-col items-center justify-center overflow-hidden"
      data-splash=""
      role="status"
      aria-label={`Opening ${APP_CONFIG.name}`}
    >
      {/* The brand wordmark: bold capitals, the R and E together in gold. Don't restyle it. */}
      <div className="jk-word" aria-hidden>
        JK DI<span className="jk-gold">RE</span>CT<span className="jk-shine">JK DIRECT</span>
      </div>
      <div className="jk-line" aria-hidden />
    </div>
  )
}
