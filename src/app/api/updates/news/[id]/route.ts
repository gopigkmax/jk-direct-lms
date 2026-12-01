import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { updatesRepository } from '@/modules/updates/infrastructure/prisma-updates-repository'
import { removeNews } from '@/modules/updates/application/use-cases'

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('update:manage')
    const { id } = await ctx.params
    await removeNews(updatesRepository, id)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'news.removed', subjectKind: 'news_item', subjectId: id, summary: 'Removed a home-screen update' })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
