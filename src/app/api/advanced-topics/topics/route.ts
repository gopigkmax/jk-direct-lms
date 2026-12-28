import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { createTopic } from '@/modules/advanced-topics/application/advanced-topics'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'

/** Add a topic to Advanced Topics. */
export async function POST(req: Request) {
  try {
    await requirePermission('advanced-topic:manage')
    const body = (await req.json()) as { title?: string; durationMinutes?: number }
    return NextResponse.json(await createTopic(advancedTopicsRepository, body), { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
