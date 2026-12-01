import { describe, it, expect } from 'vitest'
import {
  decideAccess,
  normalizeInvite,
  normalizeEmail,
  parseEmailList,
  isFloorEmail,
  AccessValidationError,
  type AccessUser,
} from './access-user'

function makeUser(overrides: Partial<AccessUser> = {}): AccessUser {
  return {
    id: 'u1',
    email: 'staff@example.com',
    clerkUserId: 'clerk_1',
    name: 'Staff',
    role: 'member',
    status: 'active',
    invitedByEmail: 'admin@example.com',
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }
}

describe('decideAccess — invite-only, deny by default', () => {
  it('denies an unknown user (no row) as not-invited', () => {
    expect(decideAccess(null, { floorEmail: false })).toEqual({
      allowed: false,
      reason: 'not-invited',
    })
  })

  it('admits an active member with their role', () => {
    expect(decideAccess(makeUser(), { floorEmail: false })).toEqual({
      allowed: true,
      role: 'member',
    })
  })

  it('admits an active super_admin', () => {
    expect(decideAccess(makeUser({ role: 'super_admin' }), { floorEmail: false })).toEqual({
      allowed: true,
      role: 'super_admin',
    })
  })

  it('denies a deactivated user even though the row exists', () => {
    expect(decideAccess(makeUser({ status: 'deactivated' }), { floorEmail: false })).toEqual({
      allowed: false,
      reason: 'deactivated',
    })
  })
})

describe('decideAccess — SUPER_ADMIN_EMAILS floor (break-glass)', () => {
  it('admits a floor email with no row at all (bootstrap)', () => {
    expect(decideAccess(null, { floorEmail: true })).toEqual({
      allowed: true,
      role: 'super_admin',
    })
  })

  it('a floor email cannot be locked out by a deactivated row', () => {
    expect(decideAccess(makeUser({ status: 'deactivated' }), { floorEmail: true })).toEqual({
      allowed: true,
      role: 'super_admin',
    })
  })

  it('a floor email outranks a member row', () => {
    expect(decideAccess(makeUser({ role: 'member' }), { floorEmail: true })).toEqual({
      allowed: true,
      role: 'super_admin',
    })
  })
})

describe('normalizeInvite', () => {
  it('lower-cases + trims the email and defaults role to member', () => {
    expect(normalizeInvite({ email: '  Lal@ARPO.in ' })).toEqual({
      email: 'lal@arpo.in',
      role: 'member',
    })
  })

  it('accepts an explicit super_admin role', () => {
    expect(normalizeInvite({ email: 'a@b.com', role: 'super_admin' }).role).toBe('super_admin')
  })

  it('rejects an empty email', () => {
    expect(() => normalizeInvite({ email: '   ' })).toThrow(AccessValidationError)
  })

  it('rejects a malformed email', () => {
    expect(() => normalizeInvite({ email: 'not-an-email' })).toThrow(AccessValidationError)
  })

  it('normalizes any role key without checking existence (that is the use-case job)', () => {
    // Roles are data now — the domain no longer knows which role keys are valid.
    expect(normalizeInvite({ email: 'a@b.com', role: '  Field-Officer ' }).role).toBe(
      'field-officer',
    )
  })
})

describe('email helpers', () => {
  it('normalizeEmail handles null/whitespace', () => {
    expect(normalizeEmail(undefined)).toBe('')
    expect(normalizeEmail('  A@B.COM ')).toBe('a@b.com')
  })

  it('parseEmailList splits, trims, lowercases, drops blanks', () => {
    expect(parseEmailList('A@b.com,  c@D.com , ,')).toEqual(['a@b.com', 'c@d.com'])
  })

  it('isFloorEmail matches case-insensitively and ignores empty', () => {
    const floor = parseEmailList('lal@arpo.in')
    expect(isFloorEmail('LAL@arpo.in', floor)).toBe(true)
    expect(isFloorEmail('other@arpo.in', floor)).toBe(false)
    expect(isFloorEmail(null, floor)).toBe(false)
  })
})
