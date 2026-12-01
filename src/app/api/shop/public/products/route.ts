import { NextResponse } from 'next/server'
import { jsonError } from '@/modules/shared/api'
import { purchaseRepository } from '@/modules/purchases/infrastructure/prisma-purchase-repository'
import { listShop } from '@/modules/purchases/application/use-cases'

// @public-route: the public shop window for outside customers. Returns only
// published Smart Topics products (the one thing they may buy).
export async function GET() {
  try {
    const products = await listShop(purchaseRepository, 'outside')
    return NextResponse.json(
      products.map((p) => ({ id: p.id, kind: p.kind, title: p.title, description: p.description, pricePaise: p.pricePaise })),
    )
  } catch (err) {
    return jsonError(err)
  }
}
