import { NextResponse } from 'next/server'
import { actorIds, requireSuperAdmin } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { purchaseRepository } from '@/modules/purchases/infrastructure/prisma-purchase-repository'
import { cancelOrder, confirmPayment } from '@/modules/purchases/application/use-cases'

/** Body: { action: 'confirm' | 'cancel' } — admin confirms money received, or cancels. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSuperAdmin()
    const { id } = await ctx.params
    const { action } = (await req.json()) as { action?: string }
    const order =
      action === 'cancel'
        ? await cancelOrder(purchaseRepository, id)
        : await confirmPayment(purchaseRepository, id)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: action === 'cancel' ? 'order.cancelled' : 'order.paid',
      subjectKind: 'order',
      subjectId: id,
      summary: `${action === 'cancel' ? 'Cancelled' : 'Confirmed payment for'} order: ${order.productTitle} (${order.buyerName})`,
    })
    return NextResponse.json(order)
  } catch (err) {
    return jsonError(err)
  }
}
