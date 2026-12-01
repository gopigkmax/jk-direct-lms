/**
 * ROLE domain — a role is a named bundle of permission keys (see ../permissions).
 *
 * Unlike the original fixed `member | super_admin` enum, roles are now DATA: a
 * client's super admin creates them at runtime to match their own org structure
 * and hierarchy. Enforcement is always in code — a permission means nothing unless
 * some code path checks it — so roles only ever *compose* code-defined permissions.
 *
 * Pure module: no I/O. Permission-key *validity* against the registry is checked
 * one layer up (role use-cases), keeping the domain free of the registry import.
 */
import { AccessValidationError } from './access-user'
import { PERMISSION_KEYS, withImplied } from '../permissions'

export interface AccessRole {
  id: string
  /** Stable slug, immutable after creation. This is what `app_user.role` references. */
  key: string
  name: string
  description: string | null
  permissionKeys: string[]
  /** System roles can't be deleted; `super_admin` additionally can't be edited. */
  isSystem: boolean
  createdAt: Date
  updatedAt: Date
}

/** The two built-in role keys the migration seeds. Reserved — a client can't
 *  create or delete a role with either key. */
export const SUPER_ADMIN_ROLE = 'super_admin'
export const MEMBER_ROLE = 'member'
export const RESERVED_ROLE_KEYS: readonly string[] = [SUPER_ADMIN_ROLE, MEMBER_ROLE]

export function isSuperAdminRole(roleKey: string): boolean {
  return roleKey === SUPER_ADMIN_ROLE
}

/** Slugify a role name into a stable key: lower-case, non-alphanumerics → hyphen. */
export function toRoleKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Validate + normalize a role's display name. Pure — throws on bad input. */
export function normalizeRoleName(raw: string): string {
  const name = raw.trim()
  if (name.length === 0) throw new AccessValidationError('role name is required')
  if (name.length > 60) throw new AccessValidationError('role name is too long (max 60 characters)')
  return name
}

/**
 * Resolve a user's effective permission set from their role key and (possibly
 * missing) role row. This is the security-critical read path — three invariants:
 *
 *  1. `super_admin` short-circuits to EVERY permission from the code registry,
 *     WITHOUT consulting the role row. So the break-glass floor works even against
 *     an empty/unseeded role table.
 *  2. An unknown or deleted role key (row is null) resolves to ZERO permissions —
 *     deny, never throw. Fail safe.
 *  3. Stale keys stored on a role (a permission since removed from code) are
 *     dropped, never granted.
 *
 * A role's keys are widened by what they include (`implies` in the registry:
 * changing bills includes seeing them) — so a role never needs both ticked.
 */
export function resolvePermissions(roleKey: string, role: AccessRole | null): Set<string> {
  if (isSuperAdminRole(roleKey)) return new Set(PERMISSION_KEYS)
  if (!role) return new Set()
  return new Set(withImplied(role.permissionKeys))
}
