import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { submitRevision } from '@/modules/mentorship/application/use-cases'
import { MentorshipValidationError } from '@/modules/mentorship/domain/programme'

/** Revision answers: the ones answered right leave the student's "missed" list. */
export async function POST(req: Request) {
  try {
    const session = await requirePermission('smart-topic:view')
    const appUserId = session.user?.id
    if (!appUserId) throw new MentorshipValidationError('sign in as a student')
    const body = (await req.json()) as { answers?: Record<string, string | number | null> }
    if (!body.answers || typeof body.answers !== 'object') throw new MentorshipValidationError('answers are required')
    return NextResponse.json(await submitRevision(programmeRepository, appUserId, body.answers))
  } catch (err) {
    return jsonError(err)
  }
}
