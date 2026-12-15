import 'server-only'
import { env } from '@/env'
import { pushConfigured } from '@/modules/push/infrastructure/push-delivery'

/**
 * Should this person be ASKED to turn notifications on?
 *
 * Everyone who gets the daily study reminders (see ./daily-reminders.ts) is asked. Beyond them, the
 * MetaBuilder chat's news about a change request someone filed has its own audience, so people who
 * can see that chat are asked too. MetaBuilder answers who they are with the same check the
 * chat uses to decide whether to show itself. The quiet switch in the menu stays
 * available to everyone; this only decides who gets the prompt.
 *
 * Remembered for ten minutes per email: the prompt asks on page load, and
 * MetaBuilder's answer changes only when someone is added to or removed from the app.
 */
const TTL_MS = 10 * 60 * 1000
const cache = new Map<string, { offer: boolean; at: number }>()

export async function shouldOfferPush(email: string | null, hasReminders = false): Promise<boolean> {
  if (!email || !pushConfigured()) return false
  // Anyone who gets the daily study reminders (students, staff, super admins) is asked, whatever MetaBuilder says.
  if (hasReminders) return true
  const builderId = env.NEXT_PUBLIC_METABUILDER_BUILDER_ID
  if (!builderId) return false
  const key = email.toLowerCase()
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.offer

  const url = new URL('/api/companion/visibility', env.METABUILDER_API_URL)
  url.searchParams.set('builder_id', builderId)
  url.searchParams.set('email', key)
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    // MetaBuilder down or refusing: don't prompt, and don't remember the miss.
    if (!res.ok) return false
    const offer = Boolean(((await res.json()) as { visible?: unknown }).visible)
    cache.set(key, { offer, at: Date.now() })
    return offer
  } catch {
    return false
  }
}
