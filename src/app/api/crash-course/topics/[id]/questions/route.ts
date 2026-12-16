import { NextResponse, after } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { addQuestion } from '@/modules/crash-course/application/crash-course'
import { translateInBackground } from '@/modules/crash-course/infrastructure/background-translation'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** Type in one question for a topic. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { text?: string; options?: string[]; correctIndex?: number; explanation?: string }
    const added = await addQuestion(crashCourseRepository, id, body)
    after(() => translateInBackground(session.user?.id ?? null))
    return NextResponse.json(added, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
