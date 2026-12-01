import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { confirmUpload } from '@/modules/storage/application/uploads'
import { countPages, fetchObjectBytes } from '@/modules/mentorship/infrastructure/notes-files'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { noteFolder, registerNoteFile } from '@/modules/subjects/application/use-cases'
import { SubjectValidationError } from '@/modules/subjects/domain/subjects'

/** Step 2: the file arrived; check it, count its pages, save it as a note. */
export async function POST(req: Request, ctx: { params: Promise<{ key: string }> }) {
  try {
    const session = await requirePermission('subject:manage')
    const { key } = await ctx.params
    const body = (await req.json()) as { key?: string; filename?: string; contentType?: string; title?: string }
    if (!body.key || !body.key.startsWith(noteFolder(key) + '/')) throw new SubjectValidationError('that upload does not belong here')
    const filename = body.filename ?? 'notes'
    const contentType = body.contentType ?? ''
    const { bytes } = await confirmUpload(getStorage(), body.key, contentType)
    const stored = await fetchObjectBytes(body.key)
    const pageCount = stored ? await countPages(stored, contentType, filename) : 1
    const note = await registerNoteFile(subjectRepository, key, { title: body.title, storageKey: body.key, filename, contentType, bytes, pageCount }, session.user?.id ?? null)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'subject_note.added', subjectKind: 'subject_note', subjectId: note.id, summary: `Uploaded notes “${note.title}” to ${key}` })
    return NextResponse.json(note, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
