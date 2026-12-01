import { NextResponse } from 'next/server'
import { requireAccess } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { purchaseRepository } from '@/modules/purchases/infrastructure/prisma-purchase-repository'
import { razorpayGateway } from '@/modules/purchases/infrastructure/razorpay-gateway'
import { listShop, placeOrder } from '@/modules/purchases/application/use-cases'

/** Student shop: every published product. */
export async function GET() {
  try {
    await requireAccess()
    return NextResponse.json(await listShop(purchaseRepository, 'student'))
  } catch (err) {
    return jsonError(err)
  }
}

/** A signed-in person buys. Name/email come from their account, never the form. */
export async function POST(req: Request) {
  try {
    const session = await requireAccess()
    const body = (await req.json()) as {
      productId?: string
      method?: string
      paymentRef?: string
      phone?: string
    }
    const result = await placeOrder(purchaseRepository, razorpayGateway, {
      buyerType: 'student',
      appUserId: session.user?.id ?? null,
      productId: String(body.productId ?? ''),
      buyer: { name: session.user?.name || session.email, email: session.email, phone: body.phone },
      method: body.method === 'razorpay' ? 'razorpay' : 'manual',
      paymentRef: body.paymentRef,
    })
    return NextResponse.json(result, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
