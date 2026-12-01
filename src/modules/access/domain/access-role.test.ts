import { describe, it, expect } from 'vitest'
import {
  toRoleKey,
  normalizeRoleName,
  resolvePermissions,
  isSuperAdminRole,
  type AccessRole,
} from './access-role'
import { AccessValidationError } from './access-user'
import { PERMISSION_KEYS } from '../permissions'

function makeRole(overrides: Partial<AccessRole> = {}): AccessRole {
  return {
    id: 'r1',
    key: 'field-officer',
    name: 'Field Officer',
    description: null,
    permissionKeys: [],
    isSystem: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }
}

describe('toRoleKey', () => {
  it('slugifies a display name into a stable key', () => {
    expect(toRoleKey('Field Officer')).toBe('field-officer')
    expect(toRoleKey('  Regional  Manager!! ')).toBe('regional-manager')
    expect(toRoleKey('Finance & Ops')).toBe('finance-ops')
  })
})

describe('normalizeRoleName', () => {
  it('trims and keeps the name', () => {
    expect(normalizeRoleName('  Auditor ')).toBe('Auditor')
  })
  it('rejects an empty name', () => {
    expect(() => normalizeRoleName('   ')).toThrow(AccessValidationError)
  })
  it('rejects an over-long name', () => {
    expect(() => normalizeRoleName('x'.repeat(61))).toThrow(AccessValidationError)
  })
})

describe('resolvePermissions — the security read path', () => {
  it('super_admin gets EVERY registered permission without consulting the role row', () => {
    // Invariant #1: floor works even against a null/empty role table.
    const perms = resolvePermissions('super_admin', null)
    expect([...perms].sort()).toEqual([...PERMISSION_KEYS].sort())
  })

  it('an unknown / deleted role (null row) resolves to zero permissions, never throws', () => {
    // Invariant #2: fail safe.
    expect(resolvePermissions('ghost-role', null).size).toBe(0)
  })

  it('a normal role gets exactly its stored keys', () => {
    const key = PERMISSION_KEYS[0]
    const perms = resolvePermissions('field-officer', makeRole({ permissionKeys: [key] }))
    expect([...perms]).toEqual([key])
  })

  it('drops stale keys no longer in the code registry (invariant #3)', () => {
    const perms = resolvePermissions(
      'field-officer',
      makeRole({ permissionKeys: [...PERMISSION_KEYS, 'legacy:removed'] }),
    )
    expect(perms.has('legacy:removed')).toBe(false)
    expect(perms.size).toBe(PERMISSION_KEYS.length)
  })

  it('isSuperAdminRole identifies the floor role key', () => {
    expect(isSuperAdminRole('super_admin')).toBe(true)
    expect(isSuperAdminRole('member')).toBe(false)
  })
})

describe('implied permissions (changing includes seeing)', () => {
  const r = (permissionKeys: string[]): AccessRole => ({
    id: 'r', key: 'r', name: 'R', description: null, permissionKeys, isSystem: false, createdAt: new Date(0), updatedAt: new Date(0),
  })

  it('a change key brings its see key', () => {
    expect(resolvePermissions('r', r(['record:create']))).toEqual(new Set(['record:create', 'record:view']))
  })

  it('a see key alone brings nothing more', () => {
    expect(resolvePermissions('r', r(['record:view']))).toEqual(new Set(['record:view']))
  })

  it('an empty role still sees nothing', () => {
    expect(resolvePermissions('r', r([]))).toEqual(new Set())
  })
})
