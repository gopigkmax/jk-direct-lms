import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { auth, currentUser } from '@clerk/nextjs/server'
import { env } from '@/env'
import { parseEmailList, isFloorEmail, type Role, type AccessUser } from './domain/access-user'
import { isSuperAdminRole, resolvePermissions } from './domain/access-role'
import { resolveAccess } from './application/use-cases'
import { accessUserRepository } from './infrastructure/prisma-access-user-repository'
import { accessRoleRepository } from './infrastructure/prisma-access-role-repository'
import { ADMISSION_MODE } from './config'
import { VIEW_AS_COOKIE, parseViewAs, viewAsRefusal } from './domain/view-as'

/**
 * The access SESSION layer — the app-owned bridge between Clerk identity and the
 * access module. This is what pages, layouts, and route handlers call.
 *
 * Deliberately NOT in `src/lib/auth.ts`: that file is template-owned and syncs
 * to every live client, and it stays identity-only (Clerk + email allowlist).
 * Authorization lives here, in the app-owned module, so it never syncs half-wired
 * onto a client that has no `app_user` table.
 */

export interface AccessSession {
  /** The REAL signed-in Clerk id — even while viewing as someone (a pending
   *  person has no Clerk id). Never key app data on it; use `user.id`. */
  userId: string
  email: string | null
  /** The admitted user's role KEY (references the `role` table). */
  role: Role
  /** Convenience flag — super admins bypass every permission check (the floor). */
  isSuperAdmin: boolean
  /** Effective permission keys, already resolved (super admin ⇒ all). Serializable. */
  permissions: string[]
  user: AccessUser | null
  /**
   * Set only while a super admin is VIEWING AS someone (domain/view-as.ts): the
   * real person. Everything above is then the viewed person (or, viewing as a
   * role, the real person's row with that role's permissions), so every guard,
   * page and query behaves exactly as it would for them. Code that must follow
   * the real person — the activity log, push notifications, starting/stopping
   * "view as" — reads `realPerson(session)`.
   */
  actor: RealPerson | null
  /** While viewing as a role nobody may hold yet: that role's key. */
  viewingAsRole: string | null
}

/** The real signed-in person behind a session. */
export interface RealPerson {
  userId: string
  email: string | null
  role: Role
  isSuperAdmin: boolean
  user: AccessUser | null
}

/**
 * Who to write in the activity log: `actorId` is always the real person;
 * `asUserId` is who they were viewing as (null when viewing as a role, since
 * no person did it). "Arjun, acting as Seena".
 */
export function actorIds(session: AccessSession): { actorId: string | null; asUserId: string | null } {
  return {
    actorId: realPerson(session).user?.id ?? null,
    asUserId: session.actor && !session.viewingAsRole ? (session.user?.id ?? null) : null,
  }
}

/** The person actually at the keyboard — the actor while viewing as someone, else the session itself. */
export function realPerson(session: AccessSession): RealPerson {
  return session.actor ?? session
}

/** Does this session hold the given permission? Super admins always do. */
export function sessionCan(session: AccessSession, permission: string): boolean {
  return session.isSuperAdmin || session.permissions.includes(permission)
}

function domainAllowed(email: string | null): boolean {
  const domains = parseEmailList(env.ALLOWED_EMAIL_DOMAINS) // reuse the trim/lower parser
  if (domains.length === 0) return false
  const domain = (email ?? '').toLowerCase().split('@')[1] ?? ''
  return domain.length > 0 && domains.includes(domain)
}

/**
 * The REAL signed-in person's session, or null if signed out / not admitted.
 * Runs the invite-bind and floor/domain bootstrap side effects.
 *
 * Called through `getAccessSession`, which is wrapped in React `cache()`: the layout, the page and any server component
 * that asks during ONE request share one resolution (one DB lookup, not one per
 * caller). And the Clerk profile (`currentUser()`, a network call to Clerk) is
 * fetched only on a person's first sign-in — once their row is bound, their
 * email and name come from `app_user`.
 */
const getRealSession = async (): Promise<AccessSession | null> => {
  const { userId } = await auth()
  if (!userId) return null

  const floor = parseEmailList(env.SUPER_ADMIN_EMAILS)
  const { decision, user } = await resolveAccess(
    accessUserRepository,
    {
      clerkUserId: userId,
      loadProfile: async () => {
        const clerkUser = await currentUser()
        return {
          email: clerkUser?.primaryEmailAddress?.emailAddress ?? '',
          name:
            [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(' ').trim() || null,
        }
      },
    },
    {
      floorEmail: (email) => isFloorEmail(email, floor),
      domainAdmit: (email) => ADMISSION_MODE === 'domain' && domainAllowed(email),
    },
  )

  if (!decision.allowed) return null
  const email = user?.email ?? null

  // Resolve permissions. super_admin short-circuits to ALL without touching the
  // role table (invariant: the floor works against an empty/unseeded catalogue);
  // an unknown/deleted role key resolves to zero permissions (fail safe).
  const superAdmin = isSuperAdminRole(decision.role)
  const roleRow = superAdmin ? null : await accessRoleRepository.findByKey(decision.role)
  const permissions = resolvePermissions(decision.role, roleRow)

  return {
    userId,
    email,
    role: decision.role,
    isSuperAdmin: superAdmin,
    permissions: [...permissions],
    user,
    actor: null,
    viewingAsRole: null,
  }
}

/**
 * Apply a super admin's "view as" (domain/view-as.ts) to their real session.
 * Any cookie that doesn't check out — another Clerk id, a deactivated or
 * deleted person, an unknown role — is ignored, never an error.
 */
async function applyViewAs(real: AccessSession): Promise<AccessSession> {
  if (!real.isSuperAdmin) return real // a non-admin's cookie is never even read
  const target = parseViewAs((await cookies()).get(VIEW_AS_COOKIE)?.value, real.userId)
  if (!target) return real
  const actor: RealPerson = { userId: real.userId, email: real.email, role: real.role, isSuperAdmin: true, user: real.user }

  if (target.kind === 'role') {
    const roleRow = await accessRoleRepository.findByKey(target.key)
    if (!roleRow || viewAsRefusal({ isSuperAdmin: true, userId: real.user?.id ?? null }, target)) return real
    return {
      ...real,
      role: roleRow.key,
      isSuperAdmin: false,
      permissions: [...resolvePermissions(roleRow.key, roleRow)],
      actor,
      viewingAsRole: roleRow.key,
    }
  }

  const user = await accessUserRepository.findById(target.id)
  if (!user || viewAsRefusal({ isSuperAdmin: true, userId: real.user?.id ?? null }, { kind: 'user', user })) return real
  const roleRow = await accessRoleRepository.findByKey(user.role)
  return {
    userId: real.userId,
    email: user.email,
    role: user.role,
    isSuperAdmin: false,
    permissions: [...resolvePermissions(user.role, roleRow)],
    user,
    actor,
    viewingAsRole: null,
  }
}

/**
 * Resolve the current access session, or null if signed out / not admitted.
 * While a super admin is viewing as someone, this IS that person's session
 * (with `actor` = the real admin) — see `applyViewAs`.
 */
export const getAccessSession = cache(async (): Promise<AccessSession | null> => {
  const real = await getRealSession()
  return real ? applyViewAs(real) : null
})


export class ForbiddenError extends Error {
  constructor(message = 'Forbidden') {
    super(message)
    this.name = 'ForbiddenError'
  }
}

export class AccessUnauthorizedError extends Error {
  constructor() {
    super('Unauthorized')
    this.name = 'AccessUnauthorizedError'
  }
}

/** Throw unless there is an admitted user. Use to guard handlers / server actions. */
export async function requireAccess(): Promise<AccessSession> {
  const session = await getAccessSession()
  if (!session) throw new AccessUnauthorizedError()
  return session
}

/** Throw unless the admitted user is a super admin. Managing people & roles is
 *  intentionally super-admin-only — NOT expressible as a grantable permission. */
export async function requireSuperAdmin(): Promise<AccessSession> {
  const session = await requireAccess()
  if (!session.isSuperAdmin) throw new ForbiddenError()
  return session
}

/** Throw unless the REAL person is a super admin, even while they view the app
 *  as someone who isn't — used only to start, switch and stop "view as". */
export async function requireRealSuperAdmin(): Promise<AccessSession> {
  const session = await requireAccess()
  if (!realPerson(session).isSuperAdmin) throw new ForbiddenError()
  return session
}

/**
 * Throw unless the admitted user holds `permission` (super admins always pass).
 * This is the guard feature code uses — pair it with a permission declared in
 * src/modules/access/permissions.ts.
 */
export async function requirePermission(permission: string): Promise<AccessSession> {
  const session = await requireAccess()
  if (!sessionCan(session, permission)) throw new ForbiddenError()
  return session
}
