import { describe, it, expect, beforeEach } from 'vitest'
import type { AccessUser, Role, AccessStatus } from '../domain/access-user'
import type { AccessRole } from '../domain/access-role'
import type { AccessUserRepository, RoleRepository } from './ports'
import {
  resolveAccess,
  inviteUser,
  updateUserDetails,
  EmailLockedError,
  setUserRole,
  setUserStatus,
  DuplicateInviteError,
  UserNotFoundError,
  LastSuperAdminError,
} from './use-cases'
import { AccessValidationError } from '../domain/access-user'

/** In-memory fake repo — the whole point of the port abstraction. */
class FakeRepo implements AccessUserRepository {
  rows: AccessUser[] = []
  private seq = 0

  private touch(email: string, extra: Partial<AccessUser>): AccessUser {
    const now = new Date()
    const row: AccessUser = {
      id: `id_${++this.seq}`,
      email,
      clerkUserId: null,
      name: null,
      role: 'member',
      status: 'active',
      invitedByEmail: null,
      createdAt: now,
      updatedAt: now,
      ...extra,
    }
    this.rows.push(row)
    return row
  }

  async findByClerkUserId(clerkUserId: string) {
    return this.rows.find((r) => r.clerkUserId === clerkUserId) ?? null
  }
  async findByEmail(email: string) {
    return this.rows.find((r) => r.email === email) ?? null
  }
  async findById(id: string) {
    return this.rows.find((r) => r.id === id) ?? null
  }
  async list() {
    return [...this.rows]
  }
  async countActiveSuperAdmins() {
    return this.rows.filter((r) => r.role === 'super_admin' && r.status === 'active').length
  }
  async countUsersWithRole(roleKey: string) {
    return this.rows.filter((r) => r.role === roleKey).length
  }
  async createInvite(data: { email: string; name: string | null; role: Role; invitedByEmail: string | null }) {
    return this.touch(data.email, { name: data.name, role: data.role, invitedByEmail: data.invitedByEmail })
  }
  async setDetails(id: string, data: { name?: string | null; email?: string }) {
    const row = this.rows.find((r) => r.id === id)!
    Object.assign(row, data)
    return row
  }
  async createBootstrapSuperAdmin(data: {
    email: string
    clerkUserId: string
    name: string | null
  }) {
    return this.touch(data.email, {
      role: 'super_admin',
      clerkUserId: data.clerkUserId,
      name: data.name,
    })
  }
  async createMember(data: { email: string; clerkUserId: string; name: string | null }) {
    return this.touch(data.email, { clerkUserId: data.clerkUserId, name: data.name })
  }
  async bindClerkUser(id: string, data: { clerkUserId: string; name: string | null }) {
    const row = this.rows.find((r) => r.id === id)!
    row.clerkUserId = data.clerkUserId
    if (!row.name) row.name = data.name
    return row
  }
  async setRole(id: string, role: Role) {
    const row = this.rows.find((r) => r.id === id)!
    row.role = role
    return row
  }
  async setStatus(id: string, status: AccessStatus) {
    const row = this.rows.find((r) => r.id === id)!
    row.status = status
    return row
  }
}

/** In-memory role catalogue, pre-seeded with the two reserved system roles. */
class FakeRoleRepo implements RoleRepository {
  rows: AccessRole[] = []
  private seq = 0

  constructor() {
    this.seed('super_admin', 'Super admin', true)
    this.seed('member', 'Member', true)
  }
  private seed(key: string, name: string, isSystem: boolean, permissionKeys: string[] = []) {
    const now = new Date()
    this.rows.push({
      id: `role_${++this.seq}`,
      key,
      name,
      description: null,
      permissionKeys,
      isSystem,
      createdAt: now,
      updatedAt: now,
    })
  }
  async list() {
    return [...this.rows]
  }
  async findByKey(key: string) {
    return this.rows.find((r) => r.key === key) ?? null
  }
  async create(data: {
    key: string
    name: string
    description: string | null
    permissionKeys: string[]
  }) {
    const now = new Date()
    const row: AccessRole = {
      id: `role_${++this.seq}`,
      isSystem: false,
      createdAt: now,
      updatedAt: now,
      ...data,
    }
    this.rows.push(row)
    return row
  }
  async update(
    key: string,
    data: { name?: string; description?: string | null; permissionKeys?: string[] },
  ) {
    const row = this.rows.find((r) => r.key === key)!
    Object.assign(row, data)
    return row
  }
  async delete(key: string) {
    this.rows = this.rows.filter((r) => r.key !== key)
  }
}

let repo: FakeRepo
let roles: FakeRoleRepo
beforeEach(() => {
  repo = new FakeRepo()
  roles = new FakeRoleRepo()
})

describe('resolveAccess', () => {
  const identity = { clerkUserId: 'clerk_1', email: 'Staff@Example.com', name: 'Staff' }

  it('denies an unknown, non-floor identity (invite-only)', async () => {
    const { decision, user } = await resolveAccess(repo, identity, { floorEmail: false })
    expect(decision).toEqual({ allowed: false, reason: 'not-invited' })
    expect(user).toBeNull()
    expect(repo.rows).toHaveLength(0) // no accidental provisioning
  })

  it('binds an invited row to the Clerk id on first sign-in', async () => {
    await inviteUser(repo, roles, { name: 'Seena Thomas', email: 'staff@example.com', invitedByEmail: 'admin@x.com' })
    const { decision, user } = await resolveAccess(repo, identity, { floorEmail: false })
    expect(decision).toEqual({ allowed: true, role: 'member' })
    expect(user?.clerkUserId).toBe('clerk_1')
    // The name the admin gave is kept; the sign-in profile's name doesn't replace it.
    expect(user?.name).toBe('Seena Thomas')
    // Second sign-in resolves by clerk id, no duplicate row.
    await resolveAccess(repo, identity, { floorEmail: false })
    expect(repo.rows).toHaveLength(1)
  })

  it('bootstraps a floor email with no row into a super_admin', async () => {
    const { decision, user } = await resolveAccess(repo, identity, { floorEmail: true })
    expect(decision).toEqual({ allowed: true, role: 'super_admin' })
    expect(user?.role).toBe('super_admin')
    expect(repo.rows).toHaveLength(1)
  })

  it('a floor email is admitted as super_admin even if their row was deactivated', async () => {
    await inviteUser(repo, roles, { name: 'Test Person', email: 'staff@example.com', invitedByEmail: null })
    const row = await repo.findByEmail('staff@example.com')
    await repo.setStatus(row!.id, 'deactivated')
    const { decision } = await resolveAccess(repo, identity, { floorEmail: true })
    expect(decision).toEqual({ allowed: true, role: 'super_admin' })
  })

  it('domainAdmit auto-creates a member on first sign-in (domain mode)', async () => {
    const { decision, user } = await resolveAccess(repo, identity, {
      floorEmail: false,
      domainAdmit: true,
    })
    expect(decision).toEqual({ allowed: true, role: 'member' })
    expect(user?.clerkUserId).toBe('clerk_1')
    expect(repo.rows).toHaveLength(1)
  })

  it('domainAdmit does not override the floor (floor wins → super_admin)', async () => {
    const { decision } = await resolveAccess(repo, identity, {
      floorEmail: true,
      domainAdmit: true,
    })
    expect(decision).toEqual({ allowed: true, role: 'super_admin' })
    expect(repo.rows[0].role).toBe('super_admin')
  })

  it('denies a deactivated non-floor user', async () => {
    await inviteUser(repo, roles, { name: 'Test Person', email: 'staff@example.com', invitedByEmail: null })
    const row = await repo.findByEmail('staff@example.com')
    await repo.bindClerkUser(row!.id, { clerkUserId: 'clerk_1', name: 'Staff' })
    await repo.setStatus(row!.id, 'deactivated')
    const { decision } = await resolveAccess(repo, identity, { floorEmail: false })
    expect(decision).toEqual({ allowed: false, reason: 'deactivated' })
  })
})

describe('resolveAccess with a lazy identity (Clerk profile fetched only when needed)', () => {
  function lazy(email = 'Staff@Example.com') {
    const calls = { n: 0 }
    return {
      calls,
      identity: {
        clerkUserId: 'clerk_1',
        loadProfile: async () => {
          calls.n += 1
          return { email, name: 'Staff' }
        },
      },
    }
  }

  it('first sign-in: loads the profile once and binds the invite', async () => {
    await inviteUser(repo, roles, { name: 'Test Person', email: 'staff@example.com', invitedByEmail: null })
    const { calls, identity: id } = lazy()
    const { decision, user } = await resolveAccess(repo, id, { floorEmail: () => false })
    expect(decision).toEqual({ allowed: true, role: 'member' })
    expect(user?.clerkUserId).toBe('clerk_1')
    expect(calls.n).toBe(1)
  })

  it('a bound person is resolved from their row — Clerk is never asked', async () => {
    await inviteUser(repo, roles, { name: 'Test Person', email: 'staff@example.com', invitedByEmail: null })
    await resolveAccess(repo, lazy().identity, { floorEmail: () => false })
    const { calls, identity: id } = lazy()
    const { decision } = await resolveAccess(repo, id, { floorEmail: () => false })
    expect(decision).toEqual({ allowed: true, role: 'member' })
    expect(calls.n).toBe(0)
  })

  it('the floor is judged on the bound row\'s email (still wins over deactivation)', async () => {
    await inviteUser(repo, roles, { name: 'Test Person', email: 'staff@example.com', invitedByEmail: null })
    await resolveAccess(repo, lazy().identity, { floorEmail: () => false })
    const row = await repo.findByEmail('staff@example.com')
    await repo.setStatus(row!.id, 'deactivated')
    const seen: string[] = []
    const { decision } = await resolveAccess(repo, lazy().identity, {
      floorEmail: (email) => {
        seen.push(email)
        return email === 'staff@example.com'
      },
    })
    expect(seen).toEqual(['staff@example.com'])
    expect(decision).toEqual({ allowed: true, role: 'super_admin' })
  })

  it('an unknown person is still denied (the profile is loaded to check invites)', async () => {
    const { calls, identity: id } = lazy()
    const { decision } = await resolveAccess(repo, id, { floorEmail: () => false, domainAdmit: () => false })
    expect(decision).toEqual({ allowed: false, reason: 'not-invited' })
    expect(calls.n).toBe(1)
    expect(repo.rows).toHaveLength(0)
  })
})

describe('inviteUser', () => {
  it('requires a name (Home greets people by it)', async () => {
    await expect(inviteUser(repo, roles, { email: 'new@x.com', invitedByEmail: null })).rejects.toThrow(AccessValidationError)
    await expect(inviteUser(repo, roles, { name: '   ', email: 'new@x.com', invitedByEmail: null })).rejects.toThrow(AccessValidationError)
    expect(repo.rows).toHaveLength(0)
  })

  it('creates a pending member invite', async () => {
    const u = await inviteUser(repo, roles, { name: 'Test Person', email: 'New@X.com', invitedByEmail: 'admin@x.com' })
    expect(u.email).toBe('new@x.com')
    expect(u.role).toBe('member')
    expect(u.clerkUserId).toBeNull()
    expect(u.invitedByEmail).toBe('admin@x.com')
  })

  it('accepts a client-defined role that exists in the catalogue', async () => {
    await roles.create({
      key: 'field-officer',
      name: 'Field Officer',
      description: null,
      permissionKeys: [],
    })
    const u = await inviteUser(repo, roles, {
      name: 'Test Person',
      email: 'fo@x.com',
      role: 'field-officer',
      invitedByEmail: null,
    })
    expect(u.role).toBe('field-officer')
  })

  it('rejects a duplicate (case-insensitive)', async () => {
    await inviteUser(repo, roles, { name: 'Test Person', email: 'dup@x.com', invitedByEmail: null })
    await expect(
      inviteUser(repo, roles, { name: 'Test Person', email: 'DUP@x.com', invitedByEmail: null }),
    ).rejects.toThrow(DuplicateInviteError)
  })

  it('rejects a role that does not exist in the catalogue', async () => {
    await expect(
      inviteUser(repo, roles, { name: 'Test Person', email: 'a@b.com', role: 'wizard', invitedByEmail: null }),
    ).rejects.toThrow(AccessValidationError)
  })

  it('creates the sign-in account too, but leaves the row to bind on first sign-in', async () => {
    const created: string[] = []
    const u = await inviteUser(repo, roles, { name: 'Test Person', email: 'Seena@X.com', invitedByEmail: null }, {
      ensureUser: async (email) => void created.push(email),
    })
    expect(created).toEqual(['seena@x.com'])
    expect(u.clerkUserId).toBeNull()
    expect(u.warning).toBeUndefined()
  })

  it('still adds the person when the sign-in account cannot be created, with a warning', async () => {
    const u = await inviteUser(repo, roles, { name: 'Test Person', email: 'x@y.com', invitedByEmail: null }, {
      ensureUser: async () => {
        throw new Error('Clerk is down')
      },
    })
    expect(await repo.findByEmail('x@y.com')).not.toBeNull()
    expect(u.warning).toMatch(/Clerk is down/)
  })

  it('never asks the sign-in provider for a rejected add', async () => {
    let calls = 0
    const identity = { ensureUser: async () => void calls++ }
    await inviteUser(repo, roles, { name: 'Test Person', email: 'dup@x.com', invitedByEmail: null }, identity)
    await expect(inviteUser(repo, roles, { name: 'Test Person', email: 'dup@x.com', invitedByEmail: null }, identity)).rejects.toThrow(DuplicateInviteError)
    expect(calls).toBe(1)
  })
})

describe('setUserRole / setUserStatus', () => {
  it('changes a user to any existing role', async () => {
    // A standing super admin so demotion below isn't blocked by the lockout guard.
    await inviteUser(repo, roles, {
      name: 'Test Person',
      email: 'root@b.com',
      role: 'super_admin',
      invitedByEmail: null,
    })
    const u = await inviteUser(repo, roles, { name: 'Test Person', email: 'a@b.com', invitedByEmail: null })
    expect((await setUserRole(repo, roles, u.id, 'super_admin')).role).toBe('super_admin')
    expect((await setUserRole(repo, roles, u.id, 'member')).role).toBe('member')
  })

  it('rejects a role key that is not in the catalogue', async () => {
    const u = await inviteUser(repo, roles, { name: 'Test Person', email: 'a@b.com', invitedByEmail: null })
    await expect(setUserRole(repo, roles, u.id, 'boss')).rejects.toThrow(AccessValidationError)
  })

  it('deactivates and reactivates (never deletes)', async () => {
    const u = await inviteUser(repo, roles, { name: 'Test Person', email: 'a@b.com', invitedByEmail: null })
    expect((await setUserStatus(repo, u.id, 'deactivated')).status).toBe('deactivated')
    expect(repo.rows).toHaveLength(1) // row survives
    expect((await setUserStatus(repo, u.id, 'active')).status).toBe('active')
  })

  it('refuses to demote the last active super admin (server-side lockout guard)', async () => {
    const admin = await inviteUser(repo, roles, {
      name: 'Test Person',
      email: 'a@x.com',
      role: 'super_admin',
      invitedByEmail: null,
    })
    await expect(setUserRole(repo, roles, admin.id, 'member')).rejects.toThrow(LastSuperAdminError)
    // With a second admin present, demotion is allowed.
    await inviteUser(repo, roles, { name: 'Test Person', email: 'b@x.com', role: 'super_admin', invitedByEmail: null })
    expect((await setUserRole(repo, roles, admin.id, 'member')).role).toBe('member')
  })

  it('refuses to deactivate the last active super admin', async () => {
    const admin = await inviteUser(repo, roles, {
      name: 'Test Person',
      email: 'a@x.com',
      role: 'super_admin',
      invitedByEmail: null,
    })
    await expect(setUserStatus(repo, admin.id, 'deactivated')).rejects.toThrow(LastSuperAdminError)
  })

  it('a deactivated super admin does not count toward the floor of one', async () => {
    const a = await inviteUser(repo, roles, {
      name: 'Test Person',
      email: 'a@x.com',
      role: 'super_admin',
      invitedByEmail: null,
    })
    const b = await inviteUser(repo, roles, {
      name: 'Test Person',
      email: 'b@x.com',
      role: 'super_admin',
      invitedByEmail: null,
    })
    await setUserStatus(repo, b.id, 'deactivated') // now only `a` is active-super-admin
    await expect(setUserStatus(repo, a.id, 'deactivated')).rejects.toThrow(LastSuperAdminError)
  })

  it('throws on unknown id', async () => {
    await expect(setUserRole(repo, roles, 'nope', 'member')).rejects.toThrow(UserNotFoundError)
    await expect(setUserStatus(repo, 'nope', 'active')).rejects.toThrow(UserNotFoundError)
  })

  it('rejects an invalid status', async () => {
    const u = await inviteUser(repo, roles, { name: 'Test Person', email: 'a@b.com', invitedByEmail: null })
    // @ts-expect-error deliberately invalid status
    await expect(setUserStatus(repo, u.id, 'paused')).rejects.toThrow(AccessValidationError)
  })
})

describe('names and pending emails', () => {
  it('keeps the name typed when adding, also after the first sign-in', async () => {
    const u = await inviteUser(repo, roles, { email: 'seena@x.com', name: '  Seena  ', invitedByEmail: null })
    expect(u.name).toBe('Seena')
    const { user } = await resolveAccess(repo, { clerkUserId: 'user_s', email: 'seena@x.com', name: 'Seena K (Google)' }, { floorEmail: false })
    expect(user?.name).toBe('Seena')
  })

  it('changes the email of someone who has not signed in yet, and makes their sign-in account', async () => {
    const created: string[] = []
    const u = await inviteUser(repo, roles, { name: 'Test Person', email: 'siju@placeholder.example', invitedByEmail: null })
    const v = await updateUserDetails(repo, u.id, { email: 'Siju@Fynday.com', name: 'Siju' }, { ensureUser: async (e) => void created.push(e) })
    expect(v.email).toBe('siju@fynday.com')
    expect(v.name).toBe('Siju')
    expect(created).toEqual(['siju@fynday.com'])
  })

  it('refuses to change the email after the first sign-in, or onto someone else’s', async () => {
    const a = await inviteUser(repo, roles, { name: 'Test Person', email: 'a@x.com', invitedByEmail: null })
    await inviteUser(repo, roles, { name: 'Test Person', email: 'b@x.com', invitedByEmail: null })
    await expect(updateUserDetails(repo, a.id, { email: 'b@x.com' })).rejects.toThrow(DuplicateInviteError)
    await resolveAccess(repo, { clerkUserId: 'user_a', email: 'a@x.com', name: null }, { floorEmail: false })
    await expect(updateUserDetails(repo, a.id, { email: 'new@x.com' })).rejects.toThrow(EmailLockedError)
    expect((await updateUserDetails(repo, a.id, { name: 'Anna' })).name).toBe('Anna')
  })
})
