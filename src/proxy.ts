import { NextResponse } from 'next/server'
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { SIGNED_OUT_HEADER } from '@/lib/session-fetch'

/**
 * Clerk, run as the Next 16 proxy (the file formerly called `middleware.ts`):
 * "is someone signed in?". Everything not listed here requires a session; WHO
 * may use the app (invite-only, permissions) is decided server-side by
 * src/modules/access, not here. It MUST live in `src/` (this app uses a src
 * dir) or it never runs and every `auth()` call throws.
 *
 * A route is public here only if it must answer before sign-in:
 *   /api/version     the update banner's poll (the build it reports is not a secret)
 *   /offline         the service worker's no-signal fallback page
 *   /privacy         the privacy and terms pages linked from sign-in
 *   /api/integrations/metabuilder/notify   server-to-server, HMAC-authenticated
 *   /api/integrations/news-gather          the news timer, Bearer NEWS_GATHER_SECRET
 *   /api/integrations/reminders            the reminder timer, Bearer REMINDER_SECRET
 * `/manifest.webmanifest`, `/sw.js` and icons are static files, skipped by the
 * matcher below. An unlisted /api route answers 401 to anyone not signed in — if a
 * webhook is turned away, check this list first.
 */
const isPublicRoute = createRouteMatcher([
  '/',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/api/health',
  '/api/version',
  '/offline',
  '/privacy',
  '/terms',
  '/api/integrations/metabuilder/notify',
  '/api/integrations/news-gather',
  '/api/integrations/reminders',
  // Purchases: the public shop window for outside customers (Smart Topics
  // only), its enquiry/order endpoints, and Razorpay's signed payment callback.
  '/buy(.*)',
  '/api/shop/public(.*)',
  '/api/shop/verify',
])

export default clerkMiddleware(async (auth, req) => {
  if (isPublicRoute(req)) return
  // Never the sign-in page: to a screen saving an upload or an exam answer, that page looks like success.
  // SessionKeeper renews an expired session on this answer and sends the request again.
  if (req.nextUrl.pathname.startsWith('/api/')) {
    const { userId } = await auth()
    if (!userId) return NextResponse.json({ error: 'You are signed out. Refresh the page and sign in again.' }, { status: 401, headers: { [SIGNED_OUT_HEADER]: '1' } })
    return
  }
  await auth.protect()
})

export const config = {
  matcher: [
    // Skip Next internals and static files, run on everything else.
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
}
