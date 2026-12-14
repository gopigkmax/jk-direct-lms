import { redirect } from 'next/navigation'
import { auth, currentUser } from '@clerk/nextjs/server'
import { getAccessSession, sessionCan, type AccessSession } from '@/modules/access/session'
import { accessUserRepository } from '@/modules/access/infrastructure/prisma-access-user-repository'
import { accessRoleRepository } from '@/modules/access/infrastructure/prisma-access-role-repository'
import { listUsers } from '@/modules/access/application/use-cases'
import { listRoles } from '@/modules/access/application/role-use-cases'
import { isSuperAdminRole } from '@/modules/access/domain/access-role'
import { ViewAsBar } from '@/components/view-as-bar'
import { Dock, TopBar } from '@/components/app-shell/app-nav'
import { INTELLIGENCE_IN_MENU, MODULES } from '@/components/app-shell/modules'
import { PageContainer } from '@/components/page-container'
import { UpdatePrompt } from '@/components/pwa/update-prompt'
import { PushSync } from '@/components/pwa/notifications-toggle'
import { Companion } from '@/components/companion/companion'
import { BUILD_ID } from '@/modules/pwa/build-id'

import { NoAccessScreen } from './no-access'

/**
 * Authed shell + the authorization gate. The Clerk proxy (src/proxy.ts) guarantees a signed-in
 * user; this gate enforces ACCESS (src/modules/access): a signed-in user with no
 * active `app_user` row is shown a "no access" screen — deny-by-default,
 * invite-only. They never see any data. Super admins additionally get the Admin
 * nav item.
 */
// Every dashboard page is per-person and per-request. Declared so `next build`
// never test-renders a page and runs its database queries: Railway builds BEFORE
// the pre-deploy migration, so a query for a new column fails the build.
export const dynamic = 'force-dynamic'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in') // signed out — the proxy should have caught this

  const session = await getAccessSession()
  if (!session) {
    // Signed in, but not admitted (no active row). Explain, don't bounce to sign-in.
    const clerkUser = await currentUser()
    return <NoAccessScreen email={clerkUser?.primaryEmailAddress?.emailAddress ?? null} />
  }
  const isSuperAdmin = session.isSuperAdmin
  // Intelligence is off the menus for now (INTELLIGENCE_IN_MENU in modules.ts).
  const canSeeIntelligence = INTELLIGENCE_IN_MENU && sessionCan(session, 'intelligence:view')
  // Mitra is for staff only: students study and leave, so a chat was of no use to them.
  const canUseCompanion = sessionCan(session, 'companion:use') && sessionCan(session, 'progress:view-class')
  const viewAs = await viewAsBarProps(session)
  const nav = {
    // The menus (top bar tabs and phone dock) show these; a module marked offMenu is left out of both.
    allowed: MODULES.filter((m) => !m.offMenu && (!m.permission || sessionCan(session, m.permission))).map((m) => m.href),
    isSuperAdmin,
    canSeeIntelligence,
  }

  return (
    // `--view-as-h` reserves room for the "view as" band; anything sticky offsets by it (and by `--bar-h`, the top bar).
    <div className="app-shell min-h-screen" style={{ '--view-as-h': viewAs ? '2.75rem' : '0px' } as React.CSSProperties}>
      {viewAs && <ViewAsBar {...viewAs} />}
      <TopBar {...nav} name={session.user?.name ?? ''} email={session.email ?? ''} canOpenSettings={nav.allowed.includes('/settings')} canUseCompanion={canUseCompanion} />
      {/* Below lg the dock floats at the bottom: leave room so it never covers the last thing on a page. */}
      <main className="app-ui pt-3 pb-32 sm:pt-4 lg:pb-8">
        {/* Full width, no cap: the pages fill the screen edge to edge (with a gutter) and lay
            their content out in columns on wide screens instead of leaving empty sides. */}
        <PageContainer className="max-w-none lg:px-8 2xl:px-12">{children}</PageContainer>
      </main>
      {/* The one bottom banner: "new version" when this page is behind the
          deployed build, else the install hint, else the notifications offer. */}
      <UpdatePrompt buildId={BUILD_ID} />
      {/* Phones and tablets: the menu, a floating glass dock with the logo in its middle. */}
      <Dock {...nav} />
      {/* Mithra, the companion: its round button and chat window (phones open it from the top bar). */}
      {canUseCompanion && <Companion />}
      {/* Re-binds this device's push subscription to whoever is signed in. */}
      <PushSync />
    </div>
  )
}

/** What the "view as" bar needs — only loaded while a super admin is viewing as someone. */
async function viewAsBarProps(session: AccessSession) {
  if (!session.actor) return null
  const [users, roles] = await Promise.all([listUsers(accessUserRepository), listRoles(accessRoleRepository)])
  const roleName = new Map(roles.map((r) => [r.key, r.name]))
  const people = users
    .filter((u) => u.status === 'active' && !isSuperAdminRole(u.role) && u.id !== session.actor?.user?.id)
    .map((u) => ({ value: `user:${u.id}`, label: `${u.name ?? u.email} · ${roleName.get(u.role) ?? u.role}` }))
  const roleOptions = roles.filter((r) => !isSuperAdminRole(r.key)).map((r) => ({ value: `role:${r.key}`, label: r.name }))
  const asRole = session.viewingAsRole
  return {
    who: asRole ? `the ${roleName.get(asRole) ?? asRole} role` : (session.user?.name ?? session.email ?? 'someone'),
    detail: asRole ? 'nobody in particular' : (roleName.get(session.role) ?? session.role),
    current: asRole ? `role:${asRole}` : `user:${session.user?.id ?? ''}`,
    people,
    roles: roleOptions,
  }
}
