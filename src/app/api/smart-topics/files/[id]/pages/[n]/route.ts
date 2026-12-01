import { NextResponse } from 'next/server'
import { requirePermission, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { fetchObjectBytes, renderPage } from '@/modules/mentorship/infrastructure/notes-files'
import { authoriseFile } from '@/modules/mentorship/application/use-cases'
import { MentorshipNotFoundError } from '@/modules/mentorship/domain/programme'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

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
    const bytes = await fetchObjectBytes(file.storageKey)
    const jpeg = bytes ? await renderPage(bytes, file.contentType, file.filename, Number(n)) : null
    if (!jpeg) throw new MentorshipNotFoundError('page')
    return new NextResponse(new Uint8Array(jpeg), {
      headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=600', 'content-disposition': 'inline' },
    })
  } catch (err) {
    return jsonError(err)
  }
}
