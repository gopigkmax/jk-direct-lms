import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { updatesRepository } from '@/modules/updates/infrastructure/prisma-updates-repository'
import { postNews } from '@/modules/updates/application/use-cases'

/** Post a PSC news item or a current-affairs story to everyone's home screen. */
export async function POST(req: Request) {
  try {
    const session = await requirePermission('update:manage')
    const item = await postNews(updatesRepository, (await req.json()) as Record<string, unknown>, session.user?.id ?? null)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'news.posted',
      subjectKind: 'news_item',
      subjectId: item.id,
      summary: `Posted ${item.kind === 'psc' ? 'PSC news' : 'current affairs'}: ${item.title}`,
    })
    return NextResponse.json(item, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
