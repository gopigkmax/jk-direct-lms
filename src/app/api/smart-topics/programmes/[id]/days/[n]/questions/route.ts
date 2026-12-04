import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { addDayQuestion } from '@/modules/mentorship/application/use-cases'

/** The director types one fill-in-the-blank quick-check question for a day. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  try {
    await requirePermission('smart-topic:manage')
    const { id, n } = await ctx.params
    const body = (await req.json()) as { text?: string; answer?: string; acceptedAnswers?: string[] | string; explanation?: string }
    const q = await addDayQuestion(programmeRepository, id, Number(n), body)
    return NextResponse.json({ id: q.id }, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
