import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { dayReader } from '@/modules/mentorship/infrastructure/day-reader'
import { loadLlmFile } from '@/modules/mentorship/infrastructure/notes-files'
import { generateDayContent } from '@/modules/mentorship/application/use-cases'

// Reading a long handwritten PDF can take a minute or two.
export const maxDuration = 300

/** The AI reads the day's handwritten notes: topic, key facts and the 5-question quick check. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id, n } = await ctx.params
    const result = await generateDayContent(programmeRepository, dayReader, loadLlmFile, id, Number(n), session.user?.id ?? null)
    return NextResponse.json(result)
  } catch (err) {
    return jsonError(err)
  }
}
