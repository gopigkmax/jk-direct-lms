import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { deleteDayQuestion } from '@/modules/mentorship/application/use-cases'

/** Remove one quick-check question. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; qid: string }> }) {
  try {
    await requirePermission('smart-topic:manage')
    const { id, qid } = await ctx.params
    await deleteDayQuestion(programmeRepository, id, qid)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
