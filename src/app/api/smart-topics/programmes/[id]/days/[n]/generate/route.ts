import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { keepAliveJson } from '@/lib/keep-alive'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { dayReader } from '@/modules/mentorship/infrastructure/day-reader'
import { loadLlmFile } from '@/modules/mentorship/infrastructure/notes-files'
import { generateDayContent } from '@/modules/mentorship/application/use-cases'

// Two careful AI passes over every notes file of the day can take several minutes.
export const maxDuration = 900

/** The AI reads ALL the day's handwritten notes: topic, 5 key facts and 20 multiple-choice questions. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id, n } = await ctx.params
    // Minutes of silence would get the connection cut, so the answer is kept alive while the AI reads.
    return keepAliveJson(async () => {
      const result = await generateDayContent(programmeRepository, dayReader, loadLlmFile, id, Number(n), session.user?.id ?? null)
      return NextResponse.json(result)
    }, jsonError)
  } catch (err) {
    return jsonError(err)
  }
}
