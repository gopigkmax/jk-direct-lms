import { AccessValidationError } from '../domain/access-user'
import {
  RESERVED_ROLE_KEYS,
  SUPER_ADMIN_ROLE,
  normalizeRoleName,
  toRoleKey,
  type AccessRole,
} from '../domain/access-role'
import { isPermissionKey } from '../permissions'
import type { RoleRepository, AccessUserRepository } from './ports'

/**
 * Role management use-cases — the client's super admin composing roles from
 * code-defined permissions. Enforcement lives in code; these just curate the data.
 */

export class DuplicateRoleError extends Error {
  constructor(name: string) {
    super(`a role named "${name}" already exists`)
    this.name = 'DuplicateRoleError'
  }
}
export class RoleNotFoundError extends Error {
  constructor(key: string) {
    super(`role ${key} not found`)
    this.name = 'RoleNotFoundError'
  }
}
/** Attempt to edit/delete a protected system role (super_admin / member). */
export class SystemRoleError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SystemRoleError'
  }
}
/** Attempt to delete a role that people are still assigned to. */
export class RoleInUseError extends Error {
  constructor(public readonly count: number) {
    super(
      `this role is assigned to ${count} ${count === 1 ? 'person' : 'people'} — reassign them first`,
    )
    this.name = 'RoleInUseError'
  }
}

/** Validate submitted permission keys strictly (writes reject unknown keys; the
 *  read path drops them). Dedupes. */
function validatePermissionKeys(keys: readonly string[]): string[] {
  const clean = [...new Set(keys.map((k) => k.trim()).filter(Boolean))]
  const unknown = clean.filter((k) => !isPermissionKey(k))
  if (unknown.length > 0) {
    throw new AccessValidationError(`unknown permission(s): ${unknown.join(', ')}`)
  }
  return clean
}

export async function listRoles(roles: RoleRepository): Promise<AccessRole[]> {
  return roles.list()
}

export async function createRole(
  roles: RoleRepository,
  input: { name: string; description?: string | null; permissionKeys?: string[] },
): Promise<AccessRole> {
  const name = normalizeRoleName(input.name)
  const key = toRoleKey(name)
  if (key.length === 0) {
    throw new AccessValidationError('role name must contain letters or numbers')
  }
  // Compare hyphen/underscore-insensitively so "Super admin" (→ super-admin) can't
  // shadow the reserved floor key `super_admin` with a look-alike custom role.
  const canonical = key.replace(/-/g, '_')
  if (
    RESERVED_ROLE_KEYS.includes(key) ||
    RESERVED_ROLE_KEYS.includes(canonical) ||
    (await roles.findByKey(key))
  ) {
    throw new DuplicateRoleError(name)
  }
  const permissionKeys = validatePermissionKeys(input.permissionKeys ?? [])
  return roles.create({
    key,
    name,
    description: input.description?.trim() || null,
    permissionKeys,
  })
}

export async function updateRole(
  roles: RoleRepository,
  key: string,
  input: { name?: string; description?: string | null; permissionKeys?: string[] },
): Promise<AccessRole> {
  const existing = await roles.findByKey(key)
  if (!existing) throw new RoleNotFoundError(key)
  // super_admin is the immutable floor — its permissions are "all", always.
  if (existing.key === SUPER_ADMIN_ROLE) {
    throw new SystemRoleError('the super admin role always has every permission and cannot be edited')
  }
  const data: { name?: string; description?: string | null; permissionKeys?: string[] } = {}
  if (input.name !== undefined) data.name = normalizeRoleName(input.name)
  if (input.description !== undefined) data.description = input.description?.trim() || null
  if (input.permissionKeys !== undefined) {
    // A permission since removed from the code but still stored on this role is dropped, not refused:
    // otherwise a stale key sent back by an older page would block every save of the role.
    const stale = new Set(existing.permissionKeys.filter((k) => !isPermissionKey(k)))
    data.permissionKeys = validatePermissionKeys(input.permissionKeys.filter((k) => !stale.has(k.trim())))
  }
  return roles.update(key, data)
}

export async function deleteRole(
  roles: RoleRepository,
  users: AccessUserRepository,
  key: string,
): Promise<void> {
  const existing = await roles.findByKey(key)
  if (!existing) throw new RoleNotFoundError(key)
  if (existing.isSystem) {
    throw new SystemRoleError('the super admin and member roles are built in and cannot be deleted')
  }
  // Count holders of ANY status — a deactivated holder reactivated later would
  // otherwise point at a deleted role.
  const count = await users.countUsersWithRole(key)
  if (count > 0) throw new RoleInUseError(count)
  await roles.delete(key)
}
