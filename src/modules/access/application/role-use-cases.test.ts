import { describe, it, expect, beforeEach } from 'vitest'
import type { AccessRole } from '../domain/access-role'
import type { RoleRepository, AccessUserRepository } from './ports'
import {
  createRole,
  updateRole,
  deleteRole,
  DuplicateRoleError,
  RoleNotFoundError,
  SystemRoleError,
  RoleInUseError,
} from './role-use-cases'
import { AccessValidationError } from '../domain/access-user'
import { PERMISSION_KEYS } from '../permissions'

class FakeRoleRepo implements RoleRepository {
  rows: AccessRole[] = []
  private seq = 0
  constructor() {
    this.seed('super_admin', 'Super admin', true)
    this.seed('member', 'Member', true)
  }
  private seed(key: string, name: string, isSystem: boolean) {
    const now = new Date()
    this.rows.push({
      id: `role_${++this.seq}`,
      key,
      name,
      description: null,
      permissionKeys: [],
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

/** Minimal user repo — only countUsersWithRole matters here. */
class FakeUserRepo implements Partial<AccessUserRepository> {
  constructor(public holders: Record<string, number> = {}) {}
  async countUsersWithRole(roleKey: string) {
    return this.holders[roleKey] ?? 0
  }
}

const users = (holders: Record<string, number> = {}) =>
  new FakeUserRepo(holders) as unknown as AccessUserRepository

let roles: FakeRoleRepo
beforeEach(() => {
  roles = new FakeRoleRepo()
})

const somePerm = PERMISSION_KEYS[0]

describe('createRole', () => {
  it('creates a role, slugifying the name into a key', async () => {
    const r = await createRole(roles, { name: 'Field Officer', permissionKeys: [somePerm] })
    expect(r.key).toBe('field-officer')
    expect(r.isSystem).toBe(false)
    expect(r.permissionKeys).toEqual([somePerm])
  })

  it('rejects an empty name', async () => {
    await expect(createRole(roles, { name: '  ' })).rejects.toThrow(AccessValidationError)
  })

  it('rejects a name that collides with a reserved key', async () => {
    await expect(createRole(roles, { name: 'Member' })).rejects.toThrow(DuplicateRoleError)
    await expect(createRole(roles, { name: 'super admin' })).rejects.toThrow(DuplicateRoleError)
  })

  it('rejects a duplicate custom role', async () => {
    await createRole(roles, { name: 'Auditor' })
    await expect(createRole(roles, { name: 'auditor' })).rejects.toThrow(DuplicateRoleError)
  })

  it('rejects unknown permission keys', async () => {
    await expect(
      createRole(roles, { name: 'Auditor', permissionKeys: ['made:up'] }),
    ).rejects.toThrow(AccessValidationError)
  })
})

describe('updateRole', () => {
  it('edits a custom role name, description and permissions', async () => {
    const r = await createRole(roles, { name: 'Auditor' })
    const updated = await updateRole(roles, r.key, {
      name: 'Senior Auditor',
      description: 'reviews everything',
      permissionKeys: [somePerm],
    })
    expect(updated.name).toBe('Senior Auditor')
    expect(updated.permissionKeys).toEqual([somePerm])
  })

  it('lets the member system role have its permissions edited', async () => {
    const updated = await updateRole(roles, 'member', { permissionKeys: [somePerm] })
    expect(updated.permissionKeys).toEqual([somePerm])
  })

  it('refuses to edit the super_admin role', async () => {
    await expect(updateRole(roles, 'super_admin', { permissionKeys: [somePerm] })).rejects.toThrow(
      SystemRoleError,
    )
  })

  it('throws on unknown role', async () => {
    await expect(updateRole(roles, 'ghost', { name: 'x' })).rejects.toThrow(RoleNotFoundError)
  })

  it('rejects unknown permission keys', async () => {
    const r = await createRole(roles, { name: 'Auditor' })
    await expect(updateRole(roles, r.key, { permissionKeys: ['nope:nope'] })).rejects.toThrow(
      AccessValidationError,
    )
  })

  it('drops a permission removed from the code that the role still carries, instead of blocking the save', async () => {
    const r = await createRole(roles, { name: 'Student', permissionKeys: [somePerm] })
    roles.rows.find((x) => x.key === r.key)!.permissionKeys.push('material:view') // removed from the registry since
    const updated = await updateRole(roles, r.key, { permissionKeys: [somePerm, 'material:view'] })
    expect(updated.permissionKeys).toEqual([somePerm])
    // a key the role never had is still refused
    await expect(updateRole(roles, r.key, { permissionKeys: ['nope:nope'] })).rejects.toThrow(AccessValidationError)
  })
})

describe('deleteRole', () => {
  it('deletes an unused custom role', async () => {
    const r = await createRole(roles, { name: 'Temp' })
    await deleteRole(roles, users(), r.key)
    expect(await roles.findByKey(r.key)).toBeNull()
  })

  it('refuses to delete a system role', async () => {
    await expect(deleteRole(roles, users(), 'member')).rejects.toThrow(SystemRoleError)
    await expect(deleteRole(roles, users(), 'super_admin')).rejects.toThrow(SystemRoleError)
  })

  it('refuses to delete a role still assigned to people (any status)', async () => {
    const r = await createRole(roles, { name: 'Temp' })
    await expect(deleteRole(roles, users({ [r.key]: 2 }), r.key)).rejects.toThrow(RoleInUseError)
    // role survives
    expect(await roles.findByKey(r.key)).not.toBeNull()
  })

  it('throws on unknown role', async () => {
    await expect(deleteRole(roles, users(), 'ghost')).rejects.toThrow(RoleNotFoundError)
  })
})
