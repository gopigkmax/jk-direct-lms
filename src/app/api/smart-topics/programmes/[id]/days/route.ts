import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { saveDay } from '@/modules/mentorship/application/use-cases'

/** Write (or rewrite) one day's topic and notes. */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission('smart-topic:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { dayNumber?: number; title?: string; titleMl?: string; notes?: string; keyFacts?: string }
    const day = await saveDay(programmeRepository, id, body)
    return NextResponse.json(day)
  } catch (err) {
    return jsonError(err)
  }
}
