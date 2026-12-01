import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { approveDraft, discardDraft } from '@/modules/updates/application/gather'
import { gatherRepository } from '@/modules/updates/infrastructure/prisma-gather-repository'

/** Approve a gathered story (with any edits): it goes to everyone's home screen. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('update:manage')
    const { id } = await ctx.params
    const r = await approveDraft(gatherRepository, id, (await req.json()) as Record<string, unknown>, session.user?.id ?? null)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'news.approved',
      subjectKind: 'news_item',
      subjectId: id,
      summary: `Approved ${r.kind === 'psc' ? 'PSC news' : 'current affairs'}: ${r.title}`,
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}

/** Discard a gathered story. It is not offered again. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('update:manage')
    const { id } = await ctx.params
    await discardDraft(gatherRepository, id)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'news.discarded', subjectKind: 'news_item', subjectId: id, summary: 'Discarded a gathered story' })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
