import { NextResponse } from 'next/server'
import { jsonError } from '@/modules/shared/api'
import { purchaseRepository } from '@/modules/purchases/infrastructure/prisma-purchase-repository'
import { razorpayGateway } from '@/modules/purchases/infrastructure/razorpay-gateway'
import { completeOnlinePayment } from '@/modules/purchases/application/use-cases'

// @public-route: called by students AND signed-out customers after Razorpay's
// checkout. Authenticated by Razorpay's HMAC signature over the order + payment
// ids (only someone who really paid holds a valid one), not by a session.
export async function POST(req: Request) {
  try {
    const b = (await req.json()) as Record<string, unknown>
    const order = await completeOnlinePayment(purchaseRepository, razorpayGateway, {
      gatewayOrderId: String(b.razorpay_order_id ?? ''),
      paymentId: String(b.razorpay_payment_id ?? ''),
      signature: String(b.razorpay_signature ?? ''),
    })
    return NextResponse.json({ status: order.status })
  } catch (err) {
    return jsonError(err)
  }
}
