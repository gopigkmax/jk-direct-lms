import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { reorderFiles } from '@/modules/advanced-topics/application/advanced-topics'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'

/** The order a topic asks its uploaded files in. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission('advanced-topic:manage')
    const { id } = await params
    await reorderFiles(advancedTopicsRepository, id, ((await req.json()) as { files?: unknown }).files)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
