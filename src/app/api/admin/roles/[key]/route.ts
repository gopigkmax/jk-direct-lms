import { NextResponse } from 'next/server'
import { actorIds, requireSuperAdmin } from '@/modules/access/session'
import { accessRoleRepository } from '@/modules/access/infrastructure/prisma-access-role-repository'
import { accessUserRepository } from '@/modules/access/infrastructure/prisma-access-user-repository'
import { updateRole, deleteRole } from '@/modules/access/application/role-use-cases'
import { toAccessErrorResponse } from '../../_errors'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'

/**
 * Update (rename / re-describe / recompose permissions) or delete one role.
 * Super-admin only. System roles are guarded in the use-case: super_admin can't be
 * edited or deleted; member can't be deleted; a role in use can't be deleted.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ key: string }> }) {
  try {
    const admin = await requireSuperAdmin()
    const { key } = await params
    const body = (await req.json()) as {
      name?: string
      description?: string | null
      permissionKeys?: string[]
    }
    const role = await updateRole(accessRoleRepository, key, body)
    await recordActivity(activityRepository, {
      ...actorIds(admin),
      action: 'role.updated',
      subjectKind: 'role',
      subjectId: role.key,
      summary: `Updated role ${role.name}`,
      detail: { permissionKeys: role.permissionKeys },
    })
    return NextResponse.json(role)
  } catch (err) {
    return toAccessErrorResponse(err)
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  try {
    const admin = await requireSuperAdmin()
    const { key } = await params
    await deleteRole(accessRoleRepository, accessUserRepository, key)
    await recordActivity(activityRepository, {
      ...actorIds(admin),
      action: 'role.deleted',
      subjectKind: 'role',
      subjectId: key,
      summary: `Deleted role ${key}`,
    })
    return new NextResponse(null, { status: 204 })
  } catch (err) {
    return toAccessErrorResponse(err)
  }
}
