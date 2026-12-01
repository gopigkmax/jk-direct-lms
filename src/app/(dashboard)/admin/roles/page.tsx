import { redirect } from 'next/navigation'
import { requireSuperAdmin, ForbiddenError } from '@/modules/access/session'
import { accessUserRepository } from '@/modules/access/infrastructure/prisma-access-user-repository'
import { accessRoleRepository } from '@/modules/access/infrastructure/prisma-access-role-repository'
import { listUsers } from '@/modules/access/application/use-cases'
import { listRoles } from '@/modules/access/application/role-use-cases'
import { groupedPermissions } from '@/modules/access/permissions'
import { AdminNav } from '../admin-nav'
import { RolesPanel } from './roles-panel'

/**
 * Roles admin — the super-admin surface for defining the org's roles as bundles of
 * the code-declared permissions (src/modules/access/permissions.ts). Server-guarded.
 */
export default async function RolesAdminPage() {
  try {
    await requireSuperAdmin()
  } catch (err) {
    if (err instanceof ForbiddenError) redirect('/dashboard')
    throw err
  }

  const [roles, users] = await Promise.all([
    listRoles(accessRoleRepository),
    listUsers(accessUserRepository),
  ])

  // Tally holders per role (all statuses) from the single user list — cheaper than
  // a count query per role, and matches the delete guard's "any status" rule.
  const counts = new Map<string, number>()
  for (const u of users) counts.set(u.role, (counts.get(u.role) ?? 0) + 1)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Access</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Define the roles that fit your team. A role is a set of permissions;
          assign roles to people on the People tab.
        </p>
      </div>

      <AdminNav />

      <RolesPanel
        initialRoles={roles.map((r) => ({
          key: r.key,
          name: r.name,
          description: r.description,
          permissionKeys: r.permissionKeys,
          isSystem: r.isSystem,
          isSuperAdmin: r.key === 'super_admin',
          userCount: counts.get(r.key) ?? 0,
        }))}
        permissionGroups={groupedPermissions()}
      />
    </div>
  )
}
