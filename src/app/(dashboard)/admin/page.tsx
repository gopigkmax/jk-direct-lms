import { redirect } from 'next/navigation'
import { ModuleHeader } from '@/components/app-shell/module-ui'
import { requireSuperAdmin, ForbiddenError } from '@/modules/access/session'
import { accessUserRepository } from '@/modules/access/infrastructure/prisma-access-user-repository'
import { accessRoleRepository } from '@/modules/access/infrastructure/prisma-access-role-repository'
import { listUsers } from '@/modules/access/application/use-cases'
import { listRoles } from '@/modules/access/application/role-use-cases'
import { AdminNav } from './admin-nav'
import { PeoplePanel } from './people-panel'

/**
 * People admin — the super-admin surface for managing who may use the app and
 * with which role. Server-guarded: a non-super-admin is bounced to the dashboard
 * (the API is independently guarded, so this is defense-in-depth).
 */
export default async function AdminPage() {
  let session
  try {
    session = await requireSuperAdmin()
  } catch (err) {
    if (err instanceof ForbiddenError) redirect('/dashboard')
    throw err
  }

  const [users, roles] = await Promise.all([
    listUsers(accessUserRepository),
    listRoles(accessRoleRepository),
  ])
  const roleName = new Map(roles.map((r) => [r.key, r.name]))

  return (
    <div className="space-y-6">
      <ModuleHeader href="/settings" eyebrow="Configure · Access" title="People &amp; roles" back={{ href: '/settings', label: 'Configure' }} />
      <p className="-mt-3 text-sm text-muted-foreground">Invite-only — nobody can sign in until they’re added here. A person’s role decides what they see and change. Use <span className="font-medium text-foreground">View as</span> to see the app exactly as someone else does.</p>

      <AdminNav />

      <PeoplePanel
        initialUsers={users.map((u) => ({
          id: u.id,
          email: u.email,
          name: u.name,
          role: u.role,
          roleName: roleName.get(u.role) ?? u.role,
          status: u.status,
          pending: u.clerkUserId === null,
        }))}
        roles={roles.map((r) => ({ key: r.key, name: r.name }))}
        currentEmail={session.email}
      />
    </div>
  )
}
