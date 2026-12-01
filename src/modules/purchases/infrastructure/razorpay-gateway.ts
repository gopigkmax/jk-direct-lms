import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { env } from '@/env'
import { PurchaseNotConfiguredError } from '../domain/purchase'
import type { PaymentGateway } from '../application/ports'

export function razorpayConfigured(): boolean {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET)
}

/** Razorpay adapter: order creation over REST, signature check per their docs. */
export const razorpayGateway: PaymentGateway = {
  configured: razorpayConfigured,

  async createOrder({ amountPaise, receipt }) {
    const keyId = env.RAZORPAY_KEY_ID
    const secret = env.RAZORPAY_KEY_SECRET
    if (!keyId || !secret) throw new PurchaseNotConfiguredError('online payment')
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString('base64')}`,
      },
      body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt }),
    })
    if (!res.ok) throw new Error(`Razorpay order failed (${res.status})`)
    const body = (await res.json()) as { id: string }
    return { gatewayOrderId: body.id, keyId }
  },

  verifySignature({ gatewayOrderId, paymentId, signature }) {
    const secret = env.RAZORPAY_KEY_SECRET
    if (!secret) return false
    const expected = createHmac('sha256', secret).update(`${gatewayOrderId}|${paymentId}`).digest('hex')
    const a = Buffer.from(expected)
    const b = Buffer.from(signature)
    return a.length === b.length && timingSafeEqual(a, b)
  },
}
