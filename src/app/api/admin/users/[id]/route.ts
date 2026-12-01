import { NextResponse } from 'next/server'
import { actorIds, requireSuperAdmin } from '@/modules/access/session'
import { accessUserRepository } from '@/modules/access/infrastructure/prisma-access-user-repository'
import { accessRoleRepository } from '@/modules/access/infrastructure/prisma-access-role-repository'
import { setUserRole, setUserStatus, updateUserDetails } from '@/modules/access/application/use-cases'
import { clerkIdentityProvider } from '@/modules/access/infrastructure/clerk-identity-provider'
import { toAccessErrorResponse } from '../../_errors'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'

/**
 * Update one user's role and/or status (promote/demote, deactivate/reactivate),
 * or their name / pending email. Super-admin only. Removal is a status flip — there is deliberately no DELETE.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireSuperAdmin()
    const { id } = await params
    const body = (await req.json()) as { role?: string; status?: string; name?: string | null; email?: string }

    let user: Awaited<ReturnType<typeof updateUserDetails>> | undefined
    if (body.name !== undefined || body.email !== undefined) {
      user = await updateUserDetails(accessUserRepository, id, { name: body.name, email: body.email }, clerkIdentityProvider)
    }
    if (body.role !== undefined) {
      user = await setUserRole(accessUserRepository, accessRoleRepository, id, body.role)
    }
    if (body.status !== undefined) {
      user = await setUserStatus(
        accessUserRepository,
        id,
        body.status as 'active' | 'deactivated',
      )
    }
    if (!user) {
      return NextResponse.json({ error: 'nothing to update' }, { status: 400 })
    }
    const changes = [
      body.role !== undefined ? `role → ${user.role}` : null,
      body.status !== undefined ? `status → ${user.status}` : null,
      body.name !== undefined ? `name → ${user.name ?? '(none)'}` : null,
      body.email !== undefined ? `email → ${user.email}` : null,
    ].filter(Boolean)
    await recordActivity(activityRepository, {
      ...actorIds(admin),
      action: 'app_user.updated',
      subjectKind: 'app_user',
      subjectId: user.id,
      summary: `${user.email}: ${changes.join(', ')}`,
      detail: { role: body.role, status: body.status, name: body.name, email: body.email },
    })
    return NextResponse.json(user)
  } catch (err) {
    return toAccessErrorResponse(err)
  }
}
