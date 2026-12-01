import { prisma } from '@/lib/db'
import type { RoleRepository } from '../application/ports'
import type { AccessRole } from '../domain/access-role'

/**
 * Prisma implementation of RoleRepository — the only place in the access module
 * that knows Prisma for the `role` table.
 */

type Row = {
  id: string
  key: string
  name: string
  description: string | null
  permissionKeys: string[]
  isSystem: boolean
  createdAt: Date
  updatedAt: Date
}

function toEntity(row: Row): AccessRole {
  return { ...row }
}

export class PrismaRoleRepository implements RoleRepository {
  async list(): Promise<AccessRole[]> {
    // System roles first (super_admin, member), then the rest by creation order.
    const rows = await prisma.role.findMany({
      orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
    })
    return rows.map(toEntity)
  }

  async findByKey(key: string): Promise<AccessRole | null> {
    const row = await prisma.role.findUnique({ where: { key } })
    return row ? toEntity(row) : null
  }

  async create(data: {
    key: string
    name: string
    description: string | null
    permissionKeys: string[]
  }): Promise<AccessRole> {
    const row = await prisma.role.create({ data: { ...data, isSystem: false } })
    return toEntity(row)
  }

  async update(
    key: string,
    data: { name?: string; description?: string | null; permissionKeys?: string[] },
  ): Promise<AccessRole> {
    const row = await prisma.role.update({ where: { key }, data })
    return toEntity(row)
  }

  async delete(key: string): Promise<void> {
    await prisma.role.delete({ where: { key } })
  }
}

/** Convenience singleton for wiring into route handlers / the session layer. */
export const accessRoleRepository = new PrismaRoleRepository()
