import { NextResponse } from 'next/server'
import { actorIds, requireSuperAdmin } from '@/modules/access/session'
import { clerkIdentityProvider } from '@/modules/access/infrastructure/clerk-identity-provider'
import { accessUserRepository } from '@/modules/access/infrastructure/prisma-access-user-repository'
import { accessRoleRepository } from '@/modules/access/infrastructure/prisma-access-role-repository'
import { listUsers, inviteUser } from '@/modules/access/application/use-cases'
import { toAccessErrorResponse } from '../_errors'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'

/**
 * People admin — list + add. Super-admin only (enforced server-side; the UI gate
 * is only cosmetic). No business logic here: authenticate, parse, delegate.
 */

export async function GET() {
  try {
    await requireSuperAdmin()
    const users = await listUsers(accessUserRepository)
    return NextResponse.json(users)
  } catch (err) {
    return toAccessErrorResponse(err)
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireSuperAdmin()
    const body = (await req.json()) as { email?: string; name?: string | null; role?: string }
    const user = await inviteUser(accessUserRepository, accessRoleRepository, {
      email: body.email ?? '',
      name: body.name ?? null,
      role: body.role ?? 'member',
      invitedByEmail: admin.email,
    }, clerkIdentityProvider)
    await recordActivity(activityRepository, {
      ...actorIds(admin),
      action: 'app_user.added',
      subjectKind: 'app_user',
      subjectId: user.id,
      summary: `Added ${user.name ? `${user.name} (${user.email})` : user.email} as ${user.role}`,
    })
    return NextResponse.json(user, { status: 201 })
  } catch (err) {
    return toAccessErrorResponse(err)
  }
}
