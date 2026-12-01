import { NextResponse } from 'next/server'
import { actorIds, requireSuperAdmin } from '@/modules/access/session'
import { accessRoleRepository } from '@/modules/access/infrastructure/prisma-access-role-repository'
import { listRoles, createRole } from '@/modules/access/application/role-use-cases'
import { toAccessErrorResponse } from '../_errors'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'

/**
 * Role catalogue — list + create. Super-admin only. Roles are client-defined
 * bundles of the code-declared permissions in src/modules/access/permissions.ts.
 */

export async function GET() {
  try {
    await requireSuperAdmin()
    return NextResponse.json(await listRoles(accessRoleRepository))
  } catch (err) {
    return toAccessErrorResponse(err)
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireSuperAdmin()
    const body = (await req.json()) as {
      name?: string
      description?: string | null
      permissionKeys?: string[]
    }
    const role = await createRole(accessRoleRepository, {
      name: body.name ?? '',
      description: body.description ?? null,
      permissionKeys: body.permissionKeys ?? [],
    })
    await recordActivity(activityRepository, {
      ...actorIds(admin),
      action: 'role.created',
      subjectKind: 'role',
      subjectId: role.key,
      summary: `Created role ${role.name}`,
      detail: { permissionKeys: role.permissionKeys },
    })
    return NextResponse.json(role, { status: 201 })
  } catch (err) {
    return toAccessErrorResponse(err)
  }
}
