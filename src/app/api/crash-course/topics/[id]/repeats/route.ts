import { NextResponse, after } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { mergeRepeats } from '@/modules/crash-course/application/crash-course'
import { aiRepeatFinder } from '@/modules/crash-course/infrastructure/ai-repeat-finder'
import { translateInBackground } from '@/modules/crash-course/infrastructure/background-translation'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

export const maxDuration = 300

/** Removes questions that are in the topic twice (also once per language). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id } = await params
    const out = await mergeRepeats(crashCourseRepository, aiRepeatFinder, id, session.user?.id ?? null)
    after(() => translateInBackground(session.user?.id ?? null))
    return NextResponse.json(out)
  } catch (err) {
    return jsonError(err)
  }
}
