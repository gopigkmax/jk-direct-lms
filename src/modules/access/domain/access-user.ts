/**
 * ACCESS domain — pure authorization logic, ZERO I/O (no Prisma, no HTTP, no
 * Clerk, no env). This is the security core, so it lives in the cheapest layer
 * to test exhaustively.
 *
 * The admitted/denied decision here is the fixed invariant every internal tool
 * wants: deny by default. What a role *is* is no longer fixed — roles are DATA
 * (client-defined rows; see ./access-role and ../permissions). A `Role` here is
 * therefore just the role's key string, referencing a row in the `role` table.
 * Two keys are always present (seeded, reserved): `super_admin` and `member`.
 */

/** A role KEY — references a row in the `role` table. Not a closed enum anymore:
 *  clients define their own roles. `super_admin` and `member` are always seeded. */
export type Role = string
export type AccessStatus = 'active' | 'deactivated'

/** The local mirror of a person who may (or may not yet) use the app. */
export interface AccessUser {
  id: string
  email: string
  /** null while an invite is pending; bound to the Clerk identity on first sign-in. */
  clerkUserId: string | null
  name: string | null
  role: Role
  status: AccessStatus
  invitedByEmail: string | null
  createdAt: Date
  updatedAt: Date
}

export class AccessValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AccessValidationError'
  }
}

/** Lower-case + trim. The email is the stable natural key across the pending →
 *  bound transition, so it must be normalized identically everywhere. */
export function normalizeEmail(raw: string | null | undefined): string {
  return (raw ?? '').trim().toLowerCase()
}

/** Parse a comma-separated env list (e.g. SUPER_ADMIN_EMAILS) into normalized emails. */
export function parseEmailList(raw: string | null | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
}

/** Is this email part of the permanent break-glass floor (SUPER_ADMIN_EMAILS)? */
export function isFloorEmail(email: string | null | undefined, floor: string[]): boolean {
  const e = normalizeEmail(email)
  return e.length > 0 && floor.includes(e)
}

// ─────────────────────────────────────────────────────────────────────────────
// The access decision — the single invariant. Given the current identity, the
// mirror row (or its absence), and floor membership, decide admitted/denied and
// the effective role. Invite-only + deny-by-default lives HERE and nowhere else.
// ─────────────────────────────────────────────────────────────────────────────

export type AccessDecision =
  | { allowed: true; role: Role }
  | { allowed: false; reason: 'not-invited' | 'deactivated' }

/**
 * Pure policy. No row → denied (`not-invited`); this is what makes the template
 * invite-only by construction — an empty database admits nobody.
 *
 * The floor overrides everything: a SUPER_ADMIN_EMAILS address is always
 * admitted as `super_admin`, even with no row or a deactivated one, so the app
 * can never lock itself out (the bootstrap admin, break-glass recovery).
 */
export function decideAccess(
  user: AccessUser | null,
  opts: { floorEmail: boolean },
): AccessDecision {
  if (opts.floorEmail) return { allowed: true, role: 'super_admin' }
  if (!user) return { allowed: false, reason: 'not-invited' }
  if (user.status === 'deactivated') return { allowed: false, reason: 'deactivated' }
  return { allowed: true, role: user.role }
}

/**
 * Validate + normalize the identity fields of an add-person request. Pure: throws
 * on bad input, returns a clean value object otherwise. Persistence (id,
 * timestamps, dedup) is the caller's job.
 *
 * The role is only normalized here (trim/lower, default `member`) — whether that
 * role KEY actually exists is a data question, validated by the use-case against
 * the role repository, not statically here.
 */
export function normalizeInvite(input: { email: string; role?: string | null }): {
  email: string
  role: Role
} {
  const email = normalizeEmail(input.email)
  if (email.length === 0) throw new AccessValidationError('email is required')
  // Loose shape check — Clerk is the real verifier; this only rejects garbage.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AccessValidationError('email is not a valid address')
  }
  const role = (input.role ?? '').trim().toLowerCase() || 'member'
  return { email, role }
}

/** A display name typed by an admin: trimmed, empty ⇒ null, at most 80 characters. */
export function normalizeName(raw: string | null | undefined): string | null {
  const name = (raw ?? '').trim().replace(/\s+/g, ' ')
  if (!name) return null
  if (name.length > 80) throw new AccessValidationError('name is too long (max 80 characters)')
  return name
}
