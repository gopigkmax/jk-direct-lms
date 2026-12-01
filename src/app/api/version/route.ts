import { NextResponse } from 'next/server'
import { BUILD_ID } from '@/modules/pwa/build-id'

// @public-route: says which build this server is on, and nothing else. It is
// polled by every open tab (see src/components/pwa/update-prompt.tsx) to notice
// that an installed app is running yesterday's bundle, so it must answer before
// a session is established and must never be cached — a cached answer would
// report the build that was current when it was cached, which is precisely the
// staleness this exists to detect.
export const dynamic = 'force-dynamic'

export function GET() {
  return NextResponse.json(
    { buildId: BUILD_ID },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  )
}
