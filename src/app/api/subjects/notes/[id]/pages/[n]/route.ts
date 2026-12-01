import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { fetchObjectBytes, renderPage } from '@/modules/mentorship/infrastructure/notes-files'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { noteFile } from '@/modules/subjects/application/use-cases'
import { SubjectNotFoundError } from '@/modules/subjects/domain/subjects'

/** One page of a subject's notes file, as a JPEG (the file itself never leaves the server). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  try {
    await requirePermission('subject:view')
    const { id, n } = await ctx.params
    const file = await noteFile(subjectRepository, id)
    const bytes = await fetchObjectBytes(file.storageKey)
    const jpeg = bytes ? await renderPage(bytes, file.contentType, file.filename, Number(n)) : null
    if (!jpeg) throw new SubjectNotFoundError('page')
    return new NextResponse(new Uint8Array(jpeg), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=600', 'content-disposition': 'inline' } })
  } catch (err) {
    return jsonError(err)
  }
}
