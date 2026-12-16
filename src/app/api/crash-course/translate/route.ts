import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { translateQuestions } from '@/modules/crash-course/application/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'
import { aiQuestionAi } from '@/modules/mentorship/infrastructure/ai-translator'

// A batch is translated and then read over once more.
export const maxDuration = 300

/** Puts the next few questions into English and Malayalam. The page calls it until none are left. */
export async function POST() {
  try {
    const session = await requirePermission('task:manage')
    return NextResponse.json(await translateQuestions(crashCourseRepository, aiQuestionAi, session.user?.id ?? null))
  } catch (err) {
    return jsonError(err)
  }
}
