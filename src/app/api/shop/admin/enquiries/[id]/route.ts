import { NextResponse } from 'next/server'
import { requireSuperAdmin } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { purchaseRepository } from '@/modules/purchases/infrastructure/prisma-purchase-repository'
import { setEnquiryStatus } from '@/modules/purchases/application/use-cases'

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireSuperAdmin()
    const { id } = await ctx.params
    const { status } = (await req.json()) as { status?: string }
    return NextResponse.json(await setEnquiryStatus(purchaseRepository, id, status))
  } catch (err) {
    return jsonError(err)
  }
}
