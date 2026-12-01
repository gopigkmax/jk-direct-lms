/**
 * THE SECURITY CONTRACT — the single, loud, named artifact that fails if
 * authorization regresses.
 *
 * Other unit tests exercise these functions from a behavioral angle; this file
 * exists to state the invariants that must NEVER break, so a change that weakens
 * them produces one obvious red result pointing here. If you are an agent building
 * on this template and this file goes red, you have changed the security model —
 * stop and confirm that is intended (see AGENTS.md → "The RBAC contract").
 *
 * Pure-domain only (no I/O), so it runs in the default `npm test` with no DB.
 */
import { describe, it, expect } from 'vitest'
import { decideAccess, type AccessUser } from './domain/access-user'
import {
  resolvePermissions,
  SUPER_ADMIN_ROLE,
  MEMBER_ROLE,
  type AccessRole,
} from './domain/access-role'
import { PERMISSION_KEYS } from './permissions'
import { encodeViewAs, parseViewAs, viewAsRefusal } from './domain/view-as'

/** A minimal role row, overridable per case. */
function role(overrides: Partial<AccessRole> = {}): AccessRole {
  return {
    id: 'role_test',
    key: 'tester',
    name: 'Tester',
    description: null,
    permissionKeys: [],
    isSystem: false,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
  }
}

function user(overrides: Partial<AccessUser> = {}): AccessUser {
  return {
    id: 'user_test',
    email: 'person@company.com',
    clerkUserId: 'clerk_1',
    name: null,
    role: MEMBER_ROLE,
    status: 'active',
    invitedByEmail: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
  }
}

describe('SECURITY CONTRACT — deny by default (invite-only)', () => {
  it('denies a signed-in user with NO mirror row (empty DB admits nobody)', () => {
    expect(decideAccess(null, { floorEmail: false })).toEqual({
      allowed: false,
      reason: 'not-invited',
    })
  })

  it('denies a deactivated user', () => {
    const d = decideAccess(user({ status: 'deactivated' }), { floorEmail: false })
    expect(d.allowed).toBe(false)
  })

  it('admits an active, invited user with their stored role', () => {
    const d = decideAccess(user({ role: 'auditor' }), { floorEmail: false })
    expect(d).toEqual({ allowed: true, role: 'auditor' })
  })
})

describe('SECURITY CONTRACT — the break-glass floor', () => {
  it('admits a floor email as super_admin even with NO row (bootstrap / recovery)', () => {
    expect(decideAccess(null, { floorEmail: true })).toEqual({
      allowed: true,
      role: SUPER_ADMIN_ROLE,
    })
  })

  it('admits a floor email as super_admin even if their row is DEACTIVATED (no self-lockout)', () => {
    const d = decideAccess(user({ status: 'deactivated' }), { floorEmail: true })
    expect(d).toEqual({ allowed: true, role: SUPER_ADMIN_ROLE })
  })
})

describe('SECURITY CONTRACT — permission resolution', () => {
  it('super_admin resolves to EVERY code-defined permission WITHOUT a role row', () => {
    // The floor must work against an empty/unseeded role table — pass null.
    const perms = resolvePermissions(SUPER_ADMIN_ROLE, null)
    expect(perms).toEqual(new Set(PERMISSION_KEYS))
    expect(perms.size).toBe(PERMISSION_KEYS.length)
  })

  it('an unknown / deleted role key (null row) resolves to ZERO permissions — never throws', () => {
    expect(() => resolvePermissions('was-deleted', null)).not.toThrow()
    expect(resolvePermissions('was-deleted', null)).toEqual(new Set())
  })

  it('a fresh member (empty permissionKeys) has ZERO permissions — deny by default at the feature level', () => {
    const member = role({ key: MEMBER_ROLE, name: 'Member', isSystem: true, permissionKeys: [] })
    expect(resolvePermissions(MEMBER_ROLE, member)).toEqual(new Set())
  })

  it('grants exactly the known keys a role holds', () => {
    const known = PERMISSION_KEYS[0]
    expect(known).toBeTruthy() // guard: the registry must ship at least one key
    const r = role({ permissionKeys: [known] })
    expect(resolvePermissions(r.key, r)).toEqual(new Set([known]))
  })

  it('DROPS stale keys a role stored that are no longer in the code registry — never grants them', () => {
    const r = role({ permissionKeys: ['record:create-but-removed', 'totally:made-up'] })
    // None of those are in the registry, so nothing is granted.
    expect(resolvePermissions(r.key, r)).toEqual(new Set())
  })
})

describe('contract: "view as" can never raise anyone\'s access', () => {
  const someone = {
    id: 'u_t',
    email: 't@x.com',
    clerkUserId: null,
    name: null,
    role: MEMBER_ROLE,
    status: 'active',
    invitedByEmail: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  } satisfies AccessUser

  it('only a real super admin may view as anyone', () => {
    expect(viewAsRefusal({ isSuperAdmin: false, userId: 'u_m' }, { kind: 'user', user: someone })).not.toBeNull()
    expect(viewAsRefusal({ isSuperAdmin: false, userId: 'u_m' }, { kind: 'role', key: MEMBER_ROLE })).not.toBeNull()
  })

  it('a cookie only counts for the Clerk identity it was written for', () => {
    expect(parseViewAs(encodeViewAs('user_admin', { kind: 'user', id: 'u_t' }), 'user_other')).toBeNull()
  })

  it('nobody can be viewed as a super admin — viewing only ever narrows access', () => {
    expect(parseViewAs(`user_admin:role:${SUPER_ADMIN_ROLE}`, 'user_admin')).toBeNull()
    expect(viewAsRefusal({ isSuperAdmin: true, userId: 'u_a' }, { kind: 'role', key: SUPER_ADMIN_ROLE })).not.toBeNull()
    expect(viewAsRefusal({ isSuperAdmin: true, userId: 'u_a' }, { kind: 'user', user: { ...someone, role: SUPER_ADMIN_ROLE } })).not.toBeNull()
  })

  it('a deactivated person cannot be viewed as', () => {
    expect(viewAsRefusal({ isSuperAdmin: true, userId: 'u_a' }, { kind: 'user', user: { ...someone, status: 'deactivated' } })).not.toBeNull()
  })
})
