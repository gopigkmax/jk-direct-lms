import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { addTextNote } from '@/modules/subjects/application/use-cases'

/** Staff add typed notes to a subject. */
export async function POST(req: Request, ctx: { params: Promise<{ key: string }> }) {
  try {
    const session = await requirePermission('subject:manage')
    const { key } = await ctx.params
    const note = await addTextNote(subjectRepository, key, (await req.json()) as { title?: unknown; body?: unknown }, session.user?.id ?? null)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'subject_note.added', subjectKind: 'subject_note', subjectId: note.id, summary: `Added notes “${note.title}” to ${key}` })
    return NextResponse.json(note, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
