'use client'

import { useSyncExternalStore } from 'react'

/** Nothing to subscribe to: the answer changes exactly once, at hydration. */
const subscribe = () => () => {}

/**
 * Has this component hydrated in a real browser yet?
 *
 * Everything in the PWA banners branches on things that only exist client-side
 * — the user agent, `display-mode`, localStorage — and reading any of them
 * during a server render is either a crash or a hydration mismatch. This is the
 * gate: `false` on the server and on the first client render, `true` after.
 *
 * `useSyncExternalStore` rather than `useState(false)` + `useEffect`, because
 * setting state synchronously inside an effect triggers a cascading render and
 * is what `react-hooks/set-state-in-effect` exists to prevent. This is the
 * pattern React documents for exactly this question.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
}
