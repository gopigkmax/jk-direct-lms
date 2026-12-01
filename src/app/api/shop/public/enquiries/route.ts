import { NextResponse } from 'next/server'
import { jsonError } from '@/modules/shared/api'
import { purchaseRepository } from '@/modules/purchases/infrastructure/prisma-purchase-repository'
import { submitEnquiry } from '@/modules/purchases/application/use-cases'

// @public-route: the enquiry form on the public /buy page.
export async function POST(req: Request) {
  try {
    const b = (await req.json()) as Record<string, unknown>
    if (b.website) return NextResponse.json({ ok: true }) // honeypot
    await submitEnquiry(purchaseRepository, null, b)
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
