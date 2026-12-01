import { prisma } from '@/lib/db'
import type { AccessUserRepository } from '../application/ports'
import type { AccessUser, Role, AccessStatus } from '../domain/access-user'

/**
 * Prisma implementation of AccessUserRepository — the ONLY place in the access
 * module that knows about Prisma. Maps the persistence row (string columns) to
 * the typed domain entity.
 */

type Row = {
  id: string
  email: string
  clerkUserId: string | null
  name: string | null
  role: string
  status: string
  invitedByEmail: string | null
  createdAt: Date
  updatedAt: Date
}

function toEntity(row: Row): AccessUser {
  return {
    ...row,
    role: row.role as Role,
    status: row.status as AccessStatus,
  }
}

export class PrismaAccessUserRepository implements AccessUserRepository {
  async findByClerkUserId(clerkUserId: string): Promise<AccessUser | null> {
    const row = await prisma.appUser.findUnique({ where: { clerkUserId } })
    return row ? toEntity(row) : null
  }

  async findByEmail(email: string): Promise<AccessUser | null> {
    const row = await prisma.appUser.findUnique({ where: { email } })
    return row ? toEntity(row) : null
  }

  async findById(id: string): Promise<AccessUser | null> {
    const row = await prisma.appUser.findUnique({ where: { id } })
    return row ? toEntity(row) : null
  }

  async list(): Promise<AccessUser[]> {
    const rows = await prisma.appUser.findMany({ orderBy: [{ createdAt: 'asc' }] })
    return rows.map(toEntity)
  }

  async countActiveSuperAdmins(): Promise<number> {
    return prisma.appUser.count({ where: { role: 'super_admin', status: 'active' } })
  }

  async countUsersWithRole(roleKey: string): Promise<number> {
    // All statuses — a deactivated holder could be reactivated later.
    return prisma.appUser.count({ where: { role: roleKey } })
  }

  async createInvite(data: {
    email: string
    name: string | null
    role: Role
    invitedByEmail: string | null
  }): Promise<AccessUser> {
    const row = await prisma.appUser.create({
      data: { email: data.email, name: data.name, role: data.role, invitedByEmail: data.invitedByEmail },
    })
    return toEntity(row)
  }

  async setDetails(id: string, data: { name?: string | null; email?: string }): Promise<AccessUser> {
    const row = await prisma.appUser.update({ where: { id }, data })
    return toEntity(row)
  }

  async createBootstrapSuperAdmin(data: {
    email: string
    clerkUserId: string
    name: string | null
  }): Promise<AccessUser> {
    const row = await prisma.appUser.create({
      data: {
        email: data.email,
        clerkUserId: data.clerkUserId,
        name: data.name,
        role: 'super_admin',
        status: 'active',
      },
    })
    return toEntity(row)
  }

  async createMember(data: {
    email: string
    clerkUserId: string
    name: string | null
  }): Promise<AccessUser> {
    const row = await prisma.appUser.create({
      data: {
        email: data.email,
        clerkUserId: data.clerkUserId,
        name: data.name,
        role: 'member',
        status: 'active',
      },
    })
    return toEntity(row)
  }

  async bindClerkUser(
    id: string,
    data: { clerkUserId: string; name: string | null },
  ): Promise<AccessUser> {
    const row = await prisma.appUser.update({
      where: { id },
      // Don't clobber an existing display name with a possibly-empty one.
      data: { clerkUserId: data.clerkUserId, ...(data.name ? { name: data.name } : {}) },
    })
    return toEntity(row)
  }

  async setRole(id: string, role: Role): Promise<AccessUser> {
    const row = await prisma.appUser.update({ where: { id }, data: { role } })
    return toEntity(row)
  }

  async setStatus(id: string, status: AccessStatus): Promise<AccessUser> {
    const row = await prisma.appUser.update({ where: { id }, data: { status } })
    return toEntity(row)
  }
}

/** Convenience singleton for wiring into route handlers / the session layer. */
export const accessUserRepository = new PrismaAccessUserRepository()
