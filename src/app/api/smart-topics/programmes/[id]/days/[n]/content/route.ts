import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { saveDayContent } from '@/modules/mentorship/application/use-cases'
import type { BlankQuestionInput } from '@/modules/mentorship/domain/blank-answer'

/** The director saves a day's topic, key facts and fill-in-the-blank questions (after looking the AI's draft over). */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  try {
    await requirePermission('smart-topic:manage')
    const { id, n } = await ctx.params
    const body = (await req.json()) as { title?: string; titleMl?: string; keyFacts?: string[]; questions?: BlankQuestionInput[] }
    return NextResponse.json(await saveDayContent(programmeRepository, id, Number(n), body))
  } catch (err) {
    return jsonError(err)
  }
}
