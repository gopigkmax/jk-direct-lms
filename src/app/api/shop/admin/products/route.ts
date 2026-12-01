import { NextResponse } from 'next/server'
import { actorIds, requireSuperAdmin } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { purchaseRepository } from '@/modules/purchases/infrastructure/prisma-purchase-repository'
import { createProduct } from '@/modules/purchases/application/use-cases'

// Finances and the catalogue are super-admin-only on purpose — not a grantable permission.
export async function POST(req: Request) {
  try {
    const session = await requireSuperAdmin()
    const product = await createProduct(purchaseRepository, await req.json())
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'product.created',
      subjectKind: 'product',
      subjectId: product.id,
      summary: `Added product “${product.title}”`,
    })
    return NextResponse.json(product, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
