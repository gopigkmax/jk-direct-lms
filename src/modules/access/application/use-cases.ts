import {
  decideAccess,
  normalizeEmail,
  normalizeInvite,
  normalizeName,
  AccessValidationError,
  type AccessUser,
  type AccessDecision,
  type Role,
  type AccessStatus,
} from '../domain/access-user'
import { SUPER_ADMIN_ROLE } from '../domain/access-role'
import type { AccessUserRepository, IdentityProvider, RoleRepository } from './ports'

/**
 * Use-cases orchestrate I/O around the pure domain policy. They take their
 * dependencies as arguments (no singletons) so they're testable with a fake repo.
 */

export interface ResolvedIdentity {
  clerkUserId: string
  email: string
  name: string | null
}

/**
 * The identity with the Clerk profile fetched only if it is needed. Reading the
 * profile (`currentUser()`) is a network round trip to Clerk on every request;
 * once a person's row is bound to their Clerk id, their email and name are
 * already in `app_user`, so only a first sign-in (bind/bootstrap) pays for it.
 */
export interface LazyIdentity {
  clerkUserId: string
  loadProfile: () => Promise<{ email: string; name: string | null }>
}

/** A policy on an email — or a precomputed answer, for callers that know it. */
type EmailPolicy = boolean | ((normalizedEmail: string) => boolean)

export interface ResolvedAccess {
  decision: AccessDecision
  /** The mirror row after any bind/bootstrap side effect (null if denied w/o row). */
  user: AccessUser | null
}

/**
 * The read-path entry point, called on every authed request. Resolves the
 * signed-in Clerk identity to an access decision, performing two idempotent
 * side effects along the way:
 *
 *  - **bind**: an invited row (matched by email, no clerkUserId yet) gets the
 *    Clerk id stamped on first sign-in, so future lookups are by id.
 *  - **bootstrap**: a floor email (SUPER_ADMIN_EMAILS) with no row gets a
 *    super_admin row created, so the first admin exists in the People list
 *    without a manual invite.
 *
 * Deny is returned as data, never thrown — the caller (layout / handler) decides
 * how to respond (redirect vs 401).
 *
 * `domainAdmit` reflects ADMISSION_MODE: in 'invite' mode it is always false
 * (deny-by-default); in 'domain' mode the session layer sets it true when the
 * email's domain is on the allowlist, auto-creating a `member` on first sign-in.
 *
 * With a `LazyIdentity`, a bound person's email is their row's email (the one
 * they were invited under) and Clerk is not asked; `floorEmail`/`domainAdmit`
 * may then be functions of that email.
 */
export async function resolveAccess(
  repo: AccessUserRepository,
  identity: ResolvedIdentity | LazyIdentity,
  opts: { floorEmail: EmailPolicy; domainAdmit?: EmailPolicy },
): Promise<ResolvedAccess> {
  const clerkUserId = identity.clerkUserId

  // 1. Fast path — already bound.
  let user = await repo.findByClerkUserId(clerkUserId)

  const profile =
    'loadProfile' in identity
      ? user
        ? { email: user.email, name: user.name }
        : await identity.loadProfile()
      : identity
  const email = normalizeEmail(profile.email)
  const floorEmail = typeof opts.floorEmail === 'function' ? opts.floorEmail(email) : opts.floorEmail
  const domainAdmit =
    typeof opts.domainAdmit === 'function' ? opts.domainAdmit(email) : Boolean(opts.domainAdmit)

  // 2. Bind path — invited by email, signing in for the first time.
  if (!user && email) {
    const byEmail = await repo.findByEmail(email)
    if (byEmail && !byEmail.clerkUserId) {
      // A name the admin typed when adding them wins over the sign-in profile's.
      user = await repo.bindClerkUser(byEmail.id, { clerkUserId, name: byEmail.name ?? profile.name })
    } else {
      user = byEmail
    }
  }

  // 3. Bootstrap path — floor email that has never been seen. Create the row so
  //    the break-glass admin is a first-class, manageable user going forward.
  if (!user && floorEmail && email) {
    user = await repo.createBootstrapSuperAdmin({
      email,
      clerkUserId,
      name: profile.name,
    })
  } else if (!user && domainAdmit && email) {
    // 4. Domain path ('domain' admission mode only) — first sign-in from an
    //    allowed Workspace domain is auto-admitted as a member.
    user = await repo.createMember({ email, clerkUserId, name: profile.name })
  }

  return { decision: decideAccess(user, { floorEmail }), user }
}

export class DuplicateInviteError extends Error {
  constructor(email: string) {
    super(`${email} already has access`)
    this.name = 'DuplicateInviteError'
  }
}

/**
 * Add a new person (super-admin action). Pre-authorizes an email in `app_user`
 * with a starting role; they are admitted once they sign in via Clerk and the row
 * binds. Rejects duplicates, unknown roles and a missing name (the name is what Home greets
 * them by; without one it would fall back to the start of their email).
 *
 * With an `identity` provider, also creates their sign-in account so they can
 * sign in at once. That step can fail (network, Clerk settings) without undoing
 * the add: the person is still allowed in, and `warning` says what to fix.
 */
export async function inviteUser(
  repo: AccessUserRepository,
  roles: RoleRepository,
  input: { email: string; name?: string | null; role?: string | null; invitedByEmail: string | null },
  identity?: IdentityProvider,
): Promise<AccessUser & { warning?: string }> {
  const { email, role } = normalizeInvite(input)
  const name = normalizeName(input.name)
  if (!name) throw new AccessValidationError('name is required')
  if (!(await roles.findByKey(role))) {
    throw new AccessValidationError(`unknown role: ${role}`)
  }
  const existing = await repo.findByEmail(email)
  if (existing) throw new DuplicateInviteError(email)
  const user = await repo.createInvite({ email, name, role, invitedByEmail: input.invitedByEmail })
  return withSignInAccount(user, email, identity)
}

/** Create the sign-in account for `email`; a failure becomes a warning on the result, never an error. */
async function withSignInAccount(user: AccessUser, email: string, identity?: IdentityProvider): Promise<AccessUser & { warning?: string }> {
  if (!identity) return user
  try {
    await identity.ensureUser(email)
    return user
  } catch (e) {
    return { ...user, warning: `Their sign-in account wasn’t created (${(e as Error).message || 'unknown error'}). They can still sign up with this email.` }
  }
}

export class EmailLockedError extends Error {
  constructor() {
    super('this person has already signed in — their email comes from their sign-in account now')
    this.name = 'EmailLockedError'
  }
}

/**
 * Change a person's name, or — while they haven't signed in yet — the email
 * they'll sign in with (to replace a placeholder or fix a typo). After the
 * first sign-in the email is theirs to change in their sign-in account.
 */
export async function updateUserDetails(
  repo: AccessUserRepository,
  id: string,
  input: { name?: string | null; email?: string },
  identity?: IdentityProvider,
): Promise<AccessUser & { warning?: string }> {
  const existing = await repo.findById(id)
  if (!existing) throw new UserNotFoundError(id)
  const data: { name?: string | null; email?: string } = {}
  if (input.name !== undefined) data.name = normalizeName(input.name)
  let newEmail: string | null = null
  if (input.email !== undefined) {
    const email = normalizeInvite({ email: input.email }).email
    if (email !== existing.email) {
      if (existing.clerkUserId) throw new EmailLockedError()
      if (await repo.findByEmail(email)) throw new DuplicateInviteError(email)
      data.email = newEmail = email
    }
  }
  if (Object.keys(data).length === 0) return existing
  const user = await repo.setDetails(id, data)
  return newEmail ? withSignInAccount(user, newEmail, identity) : user
}

export async function listUsers(repo: AccessUserRepository): Promise<AccessUser[]> {
  return repo.list()
}

export class UserNotFoundError extends Error {
  constructor(id: string) {
    super(`user ${id} not found`)
    this.name = 'UserNotFoundError'
  }
}

export class LastSuperAdminError extends Error {
  constructor() {
    super('cannot remove the last active super admin — promote another first')
    this.name = 'LastSuperAdminError'
  }
}

/** Would this change strip the app of its last remaining way in as super admin?
 *  Server-side lockout guard — the UI also disables these, but that's cosmetic. */
async function wouldOrphanAdmins(
  repo: AccessUserRepository,
  target: AccessUser,
): Promise<boolean> {
  if (target.role !== 'super_admin' || target.status !== 'active') return false
  return (await repo.countActiveSuperAdmins()) <= 1
}

export async function setUserRole(
  repo: AccessUserRepository,
  roles: RoleRepository,
  id: string,
  role: string,
): Promise<AccessUser> {
  const roleKey = (role ?? '').trim().toLowerCase()
  if (!(await roles.findByKey(roleKey))) {
    throw new AccessValidationError(`unknown role: ${role}`)
  }
  const existing = await repo.findById(id)
  if (!existing) throw new UserNotFoundError(id)
  // Moving the last active super admin to any other role would lock everyone out.
  if (roleKey !== SUPER_ADMIN_ROLE && (await wouldOrphanAdmins(repo, existing))) {
    throw new LastSuperAdminError()
  }
  return repo.setRole(id, roleKey)
}

/** Deactivate/reactivate a user. Removal is ALWAYS a status flip, never a delete,
 *  so rows referenced elsewhere (reports, approvals, audit) are never orphaned. */
export async function setUserStatus(
  repo: AccessUserRepository,
  id: string,
  status: AccessStatus,
): Promise<AccessUser> {
  if (status !== 'active' && status !== 'deactivated') {
    throw new AccessValidationError('invalid status')
  }
  const existing = await repo.findById(id)
  if (!existing) throw new UserNotFoundError(id)
  // Deactivating the last active super admin would lock everyone out of /admin.
  if (status === 'deactivated' && (await wouldOrphanAdmins(repo, existing))) {
    throw new LastSuperAdminError()
  }
  return repo.setStatus(id, status)
}

export type { Role, AccessStatus }
