import { NextResponse } from 'next/server'

// @public-route: unauthenticated liveness probe — used by Railway's healthcheck
// and by MetaBuilder's dev-server readiness probe. Intentionally has no access
// guard. Keep it dependency-free (no DB) so it reports the process is up, not
// whether downstreams are healthy.
export function GET() {
  return NextResponse.json({ status: 'ok' })
}
