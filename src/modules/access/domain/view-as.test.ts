import { describe, it, expect } from 'vitest'
import { encodeViewAs, parseViewAs, viewAsRefusal } from './view-as'
import type { AccessUser } from './access-user'

const user = (over: Partial<AccessUser> = {}): AccessUser => ({
  id: 'u_siju',
  email: 'siju@example.com',
  clerkUserId: null,
  name: 'Siju',
  role: 'project-manager',
  status: 'active',
  invitedByEmail: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...over,
})

describe('parseViewAs', () => {
  it('round-trips a person and a role for the same Clerk identity', () => {
    expect(parseViewAs(encodeViewAs('user_a', { kind: 'user', id: 'u1' }), 'user_a')).toEqual({ kind: 'user', id: 'u1' })
    expect(parseViewAs(encodeViewAs('user_a', { kind: 'role', key: 'accounts' }), 'user_a')).toEqual({ kind: 'role', key: 'accounts' })
  })

  it('ignores a cookie written for a different Clerk identity (shared browser, forged)', () => {
    expect(parseViewAs(encodeViewAs('user_a', { kind: 'user', id: 'u1' }), 'user_b')).toBeNull()
  })

  it('ignores garbage, empty values and unknown kinds', () => {
    for (const raw of [null, undefined, '', 'user_a', 'user_a:user:', 'user_a:boss:x', 'user_a:user:x:y']) {
      expect(parseViewAs(raw, 'user_a')).toBeNull()
    }
  })

  it('never yields the super admin role', () => {
    expect(parseViewAs('user_a:role:super_admin', 'user_a')).toBeNull()
  })
})

describe('viewAsRefusal', () => {
  const admin = { isSuperAdmin: true, userId: 'u_arjun' }

  it('lets a super admin view as an active non-admin, pending or not', () => {
    expect(viewAsRefusal(admin, { kind: 'user', user: user() })).toBeNull()
    expect(viewAsRefusal(admin, { kind: 'user', user: user({ clerkUserId: 'user_x' }) })).toBeNull()
    expect(viewAsRefusal(admin, { kind: 'role', key: 'accounts' })).toBeNull()
  })

  it('refuses anyone who is not really a super admin', () => {
    expect(viewAsRefusal({ isSuperAdmin: false, userId: 'u_m' }, { kind: 'user', user: user() })).toBe('not-super-admin')
    expect(viewAsRefusal({ isSuperAdmin: false, userId: 'u_m' }, { kind: 'role', key: 'accounts' })).toBe('not-super-admin')
  })

  it('refuses self, deactivated people and super admins', () => {
    expect(viewAsRefusal(admin, { kind: 'user', user: user({ id: 'u_arjun' }) })).toBe('self')
    expect(viewAsRefusal(admin, { kind: 'user', user: user({ status: 'deactivated' }) })).toBe('deactivated')
    expect(viewAsRefusal(admin, { kind: 'user', user: user({ role: 'super_admin' }) })).toBe('super-admin-role')
    expect(viewAsRefusal(admin, { kind: 'role', key: 'super_admin' })).toBe('super-admin-role')
  })
})
