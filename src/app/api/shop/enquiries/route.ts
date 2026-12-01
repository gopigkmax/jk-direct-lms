import { NextResponse } from 'next/server'
import { requireAccess } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { purchaseRepository } from '@/modules/purchases/infrastructure/prisma-purchase-repository'
import { submitEnquiry } from '@/modules/purchases/application/use-cases'

export async function POST(req: Request) {
  try {
    const session = await requireAccess()
    const body = (await req.json()) as Record<string, unknown>
    await submitEnquiry(purchaseRepository, session.user?.id ?? null, {
      ...body,
      name: body.name || session.user?.name || session.email,
      email: body.email || session.email,
    })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
