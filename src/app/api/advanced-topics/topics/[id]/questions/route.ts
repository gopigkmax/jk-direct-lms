import { NextResponse, after } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { addQuestion } from '@/modules/advanced-topics/application/advanced-topics'
import { translateInBackground } from '@/modules/advanced-topics/infrastructure/background-translation'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'

/** Type in one question for a topic. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('advanced-topic:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { text?: string; options?: string[]; correctIndex?: number; explanation?: string }
    const added = await addQuestion(advancedTopicsRepository, id, body)
    after(() => translateInBackground(session.user?.id ?? null))
    return NextResponse.json(added, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
