import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getDayQuiz } from '@/modules/mentorship/application/use-cases'
import { MentorshipValidationError } from '@/modules/mentorship/domain/programme'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

/** Five random questions for the day's pop-up quiz (a fresh draw each time), without their answers. */
export async function GET(_req: Request, ctx: { params: Promise<{ n: string }> }) {
  try {
    const session = await requirePermission('smart-topic:view')
    const appUserId = session.user?.id
    if (!appUserId) throw new MentorshipValidationError('sign in as a student')
    const { n } = await ctx.params
    const quiz = await getDayQuiz(programmeRepository, appUserId, Number(n), todayInAppZone())
    return NextResponse.json(quiz, { headers: { 'cache-control': 'no-store' } })
  } catch (err) {
    return jsonError(err)
  }
}
