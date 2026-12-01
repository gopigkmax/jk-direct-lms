import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { requestUpload } from '@/modules/storage/application/uploads'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { prepareUpload, type FileOwner } from '@/modules/mentorship/application/use-cases'
import { MentorshipValidationError } from '@/modules/mentorship/domain/programme'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

/** Step 1 of an upload: sign a PUT straight to the bucket. `as: 'teacher'` needs manage. */
export async function POST(req: Request) {
  try {
    const session = await requirePermission('smart-topic:view')
    const body = (await req.json()) as {
      as?: 'teacher' | 'student'
      programmeId?: string
      dayNumber?: number
      filename?: string
      contentType?: string
      bytes?: number
    }
    let owner: FileOwner
    if (body.as === 'teacher') {
      await requirePermission('smart-topic:manage')
      owner = { kind: 'teacher' }
    } else {
      if (!session.user?.id) throw new MentorshipValidationError('sign in as a student')
      owner = { kind: 'student', appUserId: session.user.id }
    }
    if (typeof body.dayNumber !== 'number') throw new MentorshipValidationError('day is required')
    const { folder } = await prepareUpload(programmeRepository, owner, { programmeId: body.programmeId, dayNumber: body.dayNumber }, todayInAppZone())
    const signed = await requestUpload(getStorage(), {
      folder,
      filename: body.filename ?? 'file',
      contentType: body.contentType ?? '',
      declaredBytes: body.bytes ?? 0,
    })
    return NextResponse.json(signed)
  } catch (err) {
    return jsonError(err)
  }
}
