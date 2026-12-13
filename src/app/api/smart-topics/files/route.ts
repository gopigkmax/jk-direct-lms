import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { confirmUpload } from '@/modules/storage/application/uploads'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { countPages, fetchObjectBytes } from '@/modules/mentorship/infrastructure/notes-files'
import { prepareUpload, registerFile, type FileOwner } from '@/modules/mentorship/application/use-cases'
import { MentorshipValidationError } from '@/modules/mentorship/domain/programme'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

/** Step 2 of an upload: the bytes arrived, check them, count the pages, attach the file to the day. */
export async function POST(req: Request) {
  try {
    const session = await requirePermission('smart-topic:view')
    const body = (await req.json()) as {
      as?: 'teacher' | 'student'
      programmeId?: string
      dayNumber?: number
      key?: string
      filename?: string
      contentType?: string
      language?: string
    }
    let owner: FileOwner
    if (body.as === 'teacher') {
      await requirePermission('smart-topic:manage')
      owner = { kind: 'teacher' }
    } else {
      if (!session.user?.id) throw new MentorshipValidationError('sign in as a student')
      owner = { kind: 'student', appUserId: session.user.id }
    }
    if (typeof body.dayNumber !== 'number' || !body.key) throw new MentorshipValidationError('day and file are required')
    const { folder, programmeId } = await prepareUpload(programmeRepository, owner, { programmeId: body.programmeId, dayNumber: body.dayNumber }, todayInAppZone())
    const filename = body.filename ?? 'file'
    const contentType = body.contentType ?? ''
    const { bytes } = await confirmUpload(getStorage(), body.key, contentType)
    const stored = await fetchObjectBytes(body.key)
    const pageCount = stored ? await countPages(stored, contentType, filename) : 1
    const file = await registerFile(
      programmeRepository,
      owner,
      { programmeId, dayNumber: body.dayNumber, storageKey: body.key, filename, contentType, bytes, pageCount, language: body.language },
      folder,
    )
    return NextResponse.json(file, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
