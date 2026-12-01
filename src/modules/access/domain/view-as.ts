/**
 * VIEW AS — a super admin sees and acts in the app as another person (or as a
 * role nobody holds yet), to check what that person's screens look like.
 *
 * Pure module: no I/O, no cookies, no Clerk. The session layer reads the
 * `view_as` cookie and hands its value here; these functions decide whether to
 * honour it. The rule that makes it safe: the cookie is only ever considered
 * AFTER the real signed-in person has resolved to super admin, and only when it
 * names that same Clerk identity — so a cookie forged by anyone else, or left
 * behind on a shared browser by a previous admin, is ignored.
 */
import type { AccessUser } from './access-user'
import { isSuperAdminRole } from './access-role'

export const VIEW_AS_COOKIE = 'view_as'
/** How long one "view as" lasts before the app quietly returns to you. */
export const VIEW_AS_MAX_AGE_SECONDS = 12 * 60 * 60

export type ViewAsTarget = { kind: 'user'; id: string } | { kind: 'role'; key: string }

/** The cookie value: `<realClerkUserId>:user:<appUserId>` or `<realClerkUserId>:role:<roleKey>`. */
export function encodeViewAs(realClerkUserId: string, target: ViewAsTarget): string {
  return `${realClerkUserId}:${target.kind}:${target.kind === 'user' ? target.id : target.key}`
}

/** Read the cookie for THIS signed-in Clerk identity. Anything else ⇒ null. */
export function parseViewAs(raw: string | null | undefined, realClerkUserId: string): ViewAsTarget | null {
  if (!raw || !realClerkUserId) return null
  const parts = raw.split(':')
  if (parts.length !== 3) return null
  const [clerkId, kind, value] = parts
  if (clerkId !== realClerkUserId || !value) return null
  if (kind === 'user') return { kind: 'user', id: value }
  if (kind === 'role') return isSuperAdminRole(value) ? null : { kind: 'role', key: value }
  return null
}

export type ViewAsRefusal = 'not-super-admin' | 'self' | 'deactivated' | 'super-admin-role'

/**
 * May this real person view the app as this target? The real person must be a
 * super admin; the target must be someone else, still active, and not a super
 * admin (viewing as another super admin shows nothing new and would let "view
 * as" stand in for the real thing).
 */
export function viewAsRefusal(
  real: { isSuperAdmin: boolean; userId: string | null },
  target: { kind: 'user'; user: AccessUser } | { kind: 'role'; key: string },
): ViewAsRefusal | null {
  if (!real.isSuperAdmin) return 'not-super-admin'
  if (target.kind === 'role') return isSuperAdminRole(target.key) ? 'super-admin-role' : null
  if (real.userId && target.user.id === real.userId) return 'self'
  if (target.user.status !== 'active') return 'deactivated'
  if (isSuperAdminRole(target.user.role)) return 'super-admin-role'
  return null
}
