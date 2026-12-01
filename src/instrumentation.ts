/**
 * Next.js instrumentation — runs once when the server process starts (dev and
 * prod), before any request is served. Importing `@/env` here validates the
 * environment at boot, so a missing/malformed var fails fast with a clear
 * message instead of surfacing as a deep runtime error on the first request.
 *
 * Validation is skipped during CI builds via SKIP_ENV_VALIDATION (see src/env.ts).
 */
export async function register() {
  await import('@/env')
}
