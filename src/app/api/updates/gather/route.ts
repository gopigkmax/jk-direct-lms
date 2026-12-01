import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { gatherNews } from '@/modules/updates/application/gather'
import { gatherDeps } from '@/modules/updates/infrastructure/news-sources'

/**
 * Staff check the feeds for new stories. `{ manual: true }` = the "Check now"
 * button (re-checks anything not checked in the last minute); without it, only
 * sources that are due — what the review panel does by itself when it opens.
 */
export async function POST(req: Request) {
  try {
    await requirePermission('update:manage')
    const body = (await req.json().catch(() => ({}))) as { manual?: unknown }
    return NextResponse.json(await gatherNews(gatherDeps, new Date(), { manual: body.manual === true }))
  } catch (err) {
    return jsonError(err)
  }
}
