import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { deleteProgramme, publishProgramme, updateProgramme } from '@/modules/mentorship/application/use-cases'
import { MentorshipValidationError } from '@/modules/mentorship/domain/programme'

/** Publish/unpublish (`{ published }`) or edit the details (`{ title, targetExam, description }`). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { published?: boolean; title?: string; targetExam?: string; description?: string }
    if (typeof body.published === 'boolean') {
      await publishProgramme(programmeRepository, id, body.published)
      await recordActivity(activityRepository, {
        ...actorIds(session),
        action: body.published ? 'programme.published' : 'programme.unpublished',
        subjectKind: 'programme',
        subjectId: id,
        summary: body.published ? 'Published a Smart Topics programme' : 'Unpublished a Smart Topics programme',
      })
      return NextResponse.json({ ok: true })
    }
    if (typeof body.title !== 'string') throw new MentorshipValidationError('nothing to change')
    const updated = await updateProgramme(programmeRepository, id, body)
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'programme.updated',
      subjectKind: 'programme',
      subjectId: id,
      summary: `Edited Smart Topics programme “${updated.title}”`,
    })
    return NextResponse.json(updated)
  } catch (err) {
    return jsonError(err)
  }
}

/** Delete a programme and everything in it. The body must carry its exact name. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id } = await ctx.params
    const body = (await req.json().catch(() => ({}))) as { confirmTitle?: string }
    const result = await deleteProgramme(programmeRepository, id, body.confirmTitle, async (key) => {
      await getStorage().deleteObject(key)
    })
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'programme.deleted',
      subjectKind: 'programme',
      subjectId: id,
      summary: `Deleted Smart Topics programme “${result.title}”`,
    })
    return NextResponse.json({ ok: true, filesRemoved: result.filesRemoved })
  } catch (err) {
    return jsonError(err)
  }
}
