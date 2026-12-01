import { NextResponse } from 'next/server'
import { jsonError } from '@/modules/shared/api'
import { purchaseRepository } from '@/modules/purchases/infrastructure/prisma-purchase-repository'
import { razorpayGateway } from '@/modules/purchases/infrastructure/razorpay-gateway'
import { placeOrder } from '@/modules/purchases/application/use-cases'

// @public-route: an outside customer buys the Smart Topics programme without an
// account. The domain only lets them order Smart Topics; the price is read from
// the product, and the order stays pending until payment is verified/confirmed.
export async function POST(req: Request) {
  try {
    const b = (await req.json()) as Record<string, unknown>
    if (b.website) return NextResponse.json({ ok: true }) // honeypot: bots fill it
    const result = await placeOrder(purchaseRepository, razorpayGateway, {
      buyerType: 'outside',
      appUserId: null,
      productId: String(b.productId ?? ''),
      buyer: { name: b.name, email: b.email, phone: b.phone },
      method: b.method === 'razorpay' ? 'razorpay' : 'manual',
      paymentRef: b.paymentRef,
    })
    return NextResponse.json(result, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
