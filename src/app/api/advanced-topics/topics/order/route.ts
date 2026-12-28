import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { reorderTopics } from '@/modules/advanced-topics/application/advanced-topics'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'

/** The director's order for the topics. */
export async function PUT(req: Request) {
  try {
    await requirePermission('advanced-topic:manage')
    await reorderTopics(advancedTopicsRepository, ((await req.json()) as { ids?: unknown }).ids)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
