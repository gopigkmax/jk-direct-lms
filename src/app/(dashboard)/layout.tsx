import { redirect } from 'next/navigation'
import { auth, currentUser } from '@clerk/nextjs/server'
import { getAccessSession, sessionCan, type AccessSession } from '@/modules/access/session'
import { accessUserRepository } from '@/modules/access/infrastructure/prisma-access-user-repository'
import { accessRoleRepository } from '@/modules/access/infrastructure/prisma-access-role-repository'
import { listUsers } from '@/modules/access/application/use-cases'
import { listRoles } from '@/modules/access/application/role-use-cases'
import { isSuperAdminRole } from '@/modules/access/domain/access-role'
import { ViewAsBar } from '@/components/view-as-bar'
import { Sidebar, MobileBar } from '@/components/app-shell/app-nav'
import { ArcMenu } from '@/components/app-shell/arc-menu'
import { INTELLIGENCE_IN_MENU, MODULES } from '@/components/app-shell/modules'
import { PageContainer } from '@/components/page-container'
import { UpdatePrompt } from '@/components/pwa/update-prompt'
import { PushSync } from '@/components/pwa/notifications-toggle'
import { BUILD_ID } from '@/modules/pwa/build-id'
import { AccountMenu } from '@/components/account-menu'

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
  const viewAs = await viewAsBarProps(session)
  const nav = {
    // The menus (sidebar and phone dial) show these; a module marked offMenu is left out of both.
    allowed: MODULES.filter((m) => !m.offMenu && (!m.permission || sessionCan(session, m.permission))).map((m) => m.href),
    isSuperAdmin,
    canSeeIntelligence,
    account: <AccountRow name={session.user?.name ?? session.email ?? ''} />,
  }

  return (
    // `--view-as-h` reserves room for the "view as" band; anything sticky offsets by it.
    <div className="min-h-screen"style={{ '--view-as-h': viewAs ? '2.75rem' : '0px' } as React.CSSProperties}>
      {viewAs && <ViewAsBar {...viewAs} />}
      <Sidebar {...nav} />
      <MobileBar name={session.user?.name ?? ''} email={session.email ?? ''} canOpenSettings={nav.allowed.includes('/settings')} />
      <div className="lg:pl-64">
        {/* Below lg the arc menu sits at the bottom centre: leave room so it never covers the last thing on a page. */}
        <main className="app-ui pt-6 pb-24 sm:pt-8 lg:pb-10">
          <PageContainer className="max-w-6xl">{children}</PageContainer>
        </main>
      </div>
      {/* The one bottom banner: "new version" when this page is behind the
          deployed build, else the install hint, else the notifications offer. */}
      <UpdatePrompt buildId={BUILD_ID} />
      {/* Phones and tablets: the menu, a half-circle at the bottom that opens into a dial. */}
      <ArcMenu allowed={nav.allowed} isSuperAdmin={isSuperAdmin} canSeeIntelligence={canSeeIntelligence} />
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

function AccountRow({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-3 text-white">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full ring-2 ring-[#f2b705]/50">
        <AccountMenu />
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-sm font-semibold text-white">{name}</span>
        <span className="block text-[11px] text-white/45">Account & settings</span>
      </span>
    </div>
  )
}
