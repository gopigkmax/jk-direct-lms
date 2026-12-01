import { NextResponse } from 'next/server'
import { actorIds, requireSuperAdmin } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { purchaseRepository } from '@/modules/purchases/infrastructure/prisma-purchase-repository'
import { setProductPublished } from '@/modules/purchases/application/use-cases'

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSuperAdmin()
    const { id } = await ctx.params
    const { published } = (await req.json()) as { published?: boolean }
    const product = await setProductPublished(purchaseRepository, id, Boolean(published))
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: product.published ? 'product.published' : 'product.unpublished',
      subjectKind: 'product',
      subjectId: id,
      summary: `${product.published ? 'Published' : 'Hid'} product “${product.title}”`,
    })
    return NextResponse.json(product)
  } catch (err) {
    return jsonError(err)
  }
}
