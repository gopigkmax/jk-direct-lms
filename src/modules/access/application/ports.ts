import type { AccessUser, Role, AccessStatus } from '../domain/access-user'
import type { AccessRole } from '../domain/access-role'

/**
 * The ports the application layer depends on. Infrastructure provides the Prisma
 * implementations; tests provide fakes. Use-cases never import Prisma directly.
 *
 * All emails passed in are expected already normalized (lower-cased) by the
 * domain — repositories match on the normalized value.
 */
export interface AccessUserRepository {
  findByClerkUserId(clerkUserId: string): Promise<AccessUser | null>
  findByEmail(email: string): Promise<AccessUser | null>
  findById(id: string): Promise<AccessUser | null>
  list(): Promise<AccessUser[]>

  /** Count of rows that are role=super_admin AND status=active — used to refuse
   *  demoting/deactivating the last one (lockout guard). */
  countActiveSuperAdmins(): Promise<number>

  /** Count of rows holding this role key, REGARDLESS of status. Used to refuse
   *  deleting a role that anyone (incl. deactivated people) still holds — a
   *  deactivated user could be reactivated later and would orphan their role. */
  countUsersWithRole(roleKey: string): Promise<number>

  /** Create a pending invite (no clerkUserId yet). */
  createInvite(data: {
    email: string
    name: string | null
    role: Role
    invitedByEmail: string | null
  }): Promise<AccessUser>

  /** Change the name and/or email shown for a person (email only while pending — the caller checks). */
  setDetails(id: string, data: { name?: string | null; email?: string }): Promise<AccessUser>

  /** Create an already-signed-in super admin (the bootstrap/floor path). */
  createBootstrapSuperAdmin(data: {
    email: string
    clerkUserId: string
    name: string | null
  }): Promise<AccessUser>

  /** Create an already-signed-in member (the 'domain' admission path). */
  createMember(data: {
    email: string
    clerkUserId: string
    name: string | null
  }): Promise<AccessUser>

  /** Bind a Clerk identity to an existing (invited) row on first sign-in. */
  bindClerkUser(
    id: string,
    data: { clerkUserId: string; name: string | null },
  ): Promise<AccessUser>

  setRole(id: string, role: Role): Promise<AccessUser>
  setStatus(id: string, status: AccessStatus): Promise<AccessUser>
}

/**
 * The role catalogue — client-defined roles as data. Permission *validity* is a
 * code concern (checked in the use-case against the registry); this port only
 * persists the composed rows.
 */
export interface RoleRepository {
  list(): Promise<AccessRole[]>
  findByKey(key: string): Promise<AccessRole | null>
  create(data: {
    key: string
    name: string
    description: string | null
    permissionKeys: string[]
  }): Promise<AccessRole>
  /** Patch a role. Key is immutable (it is referenced by app_user.role). */
  update(
    key: string,
    data: { name?: string; description?: string | null; permissionKeys?: string[] },
  ): Promise<AccessRole>
  delete(key: string): Promise<void>
}

/**
 * The sign-in provider (Clerk). Adding a person creates their sign-in account
 * up front so they can sign in with Google or an email code straight away —
 * nothing is sent to them. It never binds the `app_user` row: that still
 * happens by email on their first sign-in, so rows survive a move to another
 * Clerk instance (ids change, emails don't).
 */
export interface IdentityProvider {
  /** Make sure a sign-in account exists for this (normalized) email. Idempotent. */
  ensureUser(email: string): Promise<void>
}
