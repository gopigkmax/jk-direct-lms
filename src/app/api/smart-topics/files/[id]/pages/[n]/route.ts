import { NextResponse } from 'next/server'
import { requirePermission, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { findNotesEnd, renderStoredPage } from '@/modules/mentorship/infrastructure/notes-files'
import { authoriseFile, withNotesEnd } from '@/modules/mentorship/application/use-cases'
import { MentorshipNotFoundError } from '@/modules/mentorship/domain/programme'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'
import { shownPart } from '@/modules/mentorship/domain/notes-cut'

/**
 * One page of a notes file as a JPEG (view only; the PDF itself never leaves the server).
 * The student's name is stamped over it in the browser (see NotesViewer).
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  try {
    const session = await requirePermission('smart-topic:view')
    const { id, n } = await ctx.params
    const file = await authoriseFile(
      programmeRepository,
      id,
      { appUserId: session.user?.id ?? null, canManage: sessionCan(session, 'smart-topic:manage') },
      todayInAppZone(),
    )
    // The practice questions after the notes are never served, whatever page is asked for.
    const keep = shownPart(await withNotesEnd(programmeRepository, file, findNotesEnd), Number(n))
    if (keep === null) throw new MentorshipNotFoundError('page')
    const jpeg = await renderStoredPage(file, Number(n), keep)
    if (!jpeg) throw new MentorshipNotFoundError('page')
    // A file's pages never change (a new upload is a new file id), so the browser may keep them for a day.
    return new NextResponse(new Uint8Array(jpeg), {
      headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400, immutable', 'content-disposition': 'inline' },
    })
  } catch (err) {
    return jsonError(err)
  }
}
