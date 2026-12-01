/**
 * The "is this page out of date" decision, as one pure function.
 *
 * Kept apart from `build-id.ts` because that module is server-only (it reads
 * the process environment) and this one has to run in the browser, where the
 * comparison actually happens. Pure, so the rule can be tested without a
 * server, a service worker or a DOM.
 */

/** Where the browser asks what the server is currently serving. */
export const VERSION_ENDPOINT = '/api/version'

/**
 * Re-check this often while the app is open. A launch from the home screen can
 * be days apart, so waiting for the next cold start leaves a stale app running
 * for a long time; and a poll that costs one tiny unauthenticated response an
 * hour is cheap enough not to think about. Foregrounding the app checks too,
 * which is what catches the common case.
 */
export const VERSION_POLL_INTERVAL_MS = 60 * 60 * 1000

/**
 * Should the "new version" banner be shown?
 *
 * Deliberately conservative: anything unknown means NO. A missing, empty or
 * unreadable answer is the normal shape of a flaky network, an expired session
 * or a half-deployed server, and none of those are a reason to interrupt
 * someone in the middle of their work. Only two ids that are both present and
 * genuinely different count as an update.
 */
export function isStaleBuild(rendered: unknown, served: unknown): boolean {
  if (typeof rendered !== 'string' || typeof served !== 'string') return false
  if (!rendered || !served) return false
  return rendered !== served
}

/** Narrow whatever `/api/version` returned down to an id we would trust. */
export function readServedBuildId(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null
  const value = (payload as { buildId?: unknown }).buildId
  return typeof value === 'string' && value.length > 0 ? value : null
}
