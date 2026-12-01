import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { removeNote } from '@/modules/subjects/application/use-cases'

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('subject:manage')
    const { id } = await ctx.params
    const storageKey = await removeNote(subjectRepository, id)
    if (storageKey) await getStorage().deleteObject(storageKey).catch(() => undefined)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'subject_note.removed', subjectKind: 'subject_note', subjectId: id, summary: 'Removed subject notes' })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
