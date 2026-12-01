'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { actorIds, realPerson, requireRealSuperAdmin } from '../session'
import { VIEW_AS_COOKIE, VIEW_AS_MAX_AGE_SECONDS, encodeViewAs, viewAsRefusal, type ViewAsTarget } from '../domain/view-as'
import { accessUserRepository } from '../infrastructure/prisma-access-user-repository'
import { accessRoleRepository } from '../infrastructure/prisma-access-role-repository'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'

/**
 * Start, switch and stop "view as" (domain/view-as.ts). Only a REAL super admin
 * may — `requireRealSuperAdmin` passes while they are already viewing as
 * someone, so switching straight from Siju to Seena works. Each start and stop
 * is a line in the activity log.
 */

export type ViewAsResult = { ok: true } | { ok: false; error: string }

const REFUSAL_WORDS = {
  'not-super-admin': 'Only a super admin can view the app as someone else.',
  self: 'That’s you.',
  deactivated: 'This person is deactivated.',
  'super-admin-role': 'Super admins already see everything.',
} as const

export async function startViewingAs(target: ViewAsTarget): Promise<ViewAsResult> {
  try {
    const session = await requireRealSuperAdmin()
    const real = realPerson(session)

    let label: string
    if (target.kind === 'user') {
      const user = await accessUserRepository.findById(target.id)
      if (!user) return { ok: false, error: 'That person no longer exists.' }
      const refusal = viewAsRefusal({ isSuperAdmin: true, userId: real.user?.id ?? null }, { kind: 'user', user })
      if (refusal) return { ok: false, error: REFUSAL_WORDS[refusal] }
      label = user.name ?? user.email
    } else {
      const role = await accessRoleRepository.findByKey(target.key)
      if (!role) return { ok: false, error: 'That role no longer exists.' }
      const refusal = viewAsRefusal({ isSuperAdmin: true, userId: real.user?.id ?? null }, target)
      if (refusal) return { ok: false, error: REFUSAL_WORDS[refusal] }
      label = `the ${role.name} role`
    }

    ;(await cookies()).set(VIEW_AS_COOKIE, encodeViewAs(real.userId, target), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: VIEW_AS_MAX_AGE_SECONDS,
    })
    await recordActivity(activityRepository, {
      actorId: actorIds(session).actorId,
      action: 'view_as.started',
      subjectKind: target.kind === 'user' ? 'app_user' : 'role',
      subjectId: target.kind === 'user' ? target.id : target.key,
      summary: `Started viewing the app as ${label}`,
    })
    revalidatePath('/', 'layout')
    return { ok: true }
  } catch {
    return { ok: false, error: 'Could not switch. Try again.' }
  }
}

export async function stopViewingAs(): Promise<ViewAsResult> {
  try {
    const session = await requireRealSuperAdmin()
    ;(await cookies()).delete(VIEW_AS_COOKIE)
    if (session.actor) {
      const roleName = session.viewingAsRole ? ((await accessRoleRepository.findByKey(session.viewingAsRole))?.name ?? session.viewingAsRole) : null
      await recordActivity(activityRepository, {
        actorId: actorIds(session).actorId,
        action: 'view_as.stopped',
        subjectKind: session.viewingAsRole ? 'role' : 'app_user',
        subjectId: session.viewingAsRole ?? session.user?.id ?? '',
        summary: `Stopped viewing the app as ${roleName ? `the ${roleName} role` : (session.user?.name ?? session.email ?? 'someone')}`,
      })
    }
    revalidatePath('/', 'layout')
    return { ok: true }
  } catch {
    return { ok: false, error: 'Could not switch back. Try again.' }
  }
}
