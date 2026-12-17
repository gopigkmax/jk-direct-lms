import 'server-only'
import { NextResponse } from 'next/server'
import { AccessUnauthorizedError, ForbiddenError } from '@/modules/access/session'

/**
 * One place to turn thrown errors into HTTP responses, so every route handler
 * stays a thin `try { … } catch (e) { return jsonError(e) }`.
 *
 * Keyed on the error CLASS NAME's suffix, so a module declares what its errors
 * mean just by naming them — no registry to keep in step:
 *
 *   AccessUnauthorizedError        → 401
 *   ForbiddenError                 → 403
 *   …ValidationError               → 400  (message shown to the person)
 *   …NotFoundError                 → 404  (message shown)
 *   …ConflictError                 → 409  (message shown)
 *   …NotConfiguredError            → 503  (an optional subsystem — storage, AI,
 *                                          push — has no credentials here)
 *   anything else                  → 500, generic message; the real error is
 *                                          logged server-side, NEVER returned
 *                                          (it can carry SQL, hostnames, keys).
 *
 * Only throw a …ValidationError/NotFound/Conflict with a message you'd be happy
 * for the person to read: those messages go straight to the browser.
 */
export function jsonError(err: unknown): NextResponse {
  if (err instanceof AccessUnauthorizedError) {
    return NextResponse.json({ error: 'Please sign in' }, { status: 401 })
  }
  if (err instanceof ForbiddenError) {
    return NextResponse.json({ error: 'You don’t have permission to do that' }, { status: 403 })
  }
  const name = err instanceof Error ? err.name : ''
  const status = /ValidationError$/.test(name)
    ? 400
    : /NotFoundError$/.test(name)
      ? 404
      : /ConflictError$/.test(name)
        ? 409
        : null
  if (status && err instanceof Error) {
    return NextResponse.json({ error: err.message }, { status })
  }
  if (name === 'LlmContentFilterError') {
    return NextResponse.json({ error: 'The AI’s safety filter blocked some of the wording in this. Upload the other parts separately, or add it by hand' }, { status: 422 })
  }
  if (/NotConfiguredError$/.test(name)) {
    return NextResponse.json({ error: 'This feature isn’t set up yet' }, { status: 503 })
  }
  console.error('[api] unhandled error', err)
  return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
}
