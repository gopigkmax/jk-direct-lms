import { NextResponse, after } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { mergeRepeats } from '@/modules/advanced-topics/application/advanced-topics'
import { aiRepeatFinder } from '@/modules/advanced-topics/infrastructure/ai-repeat-finder'
import { translateInBackground } from '@/modules/advanced-topics/infrastructure/background-translation'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'

export const maxDuration = 300

/** Removes questions that are in the topic twice (also once per language). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('advanced-topic:manage')
    const { id } = await params
    const out = await mergeRepeats(advancedTopicsRepository, aiRepeatFinder, id, session.user?.id ?? null)
    after(() => translateInBackground(session.user?.id ?? null))
    return NextResponse.json(out)
  } catch (err) {
    return jsonError(err)
  }
}
