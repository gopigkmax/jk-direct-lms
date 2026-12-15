import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { createTopic } from '@/modules/crash-course/application/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** Add a topic to the crash course. */
export async function POST(req: Request) {
  try {
    await requirePermission('task:manage')
    const body = (await req.json()) as { title?: string; durationMinutes?: number }
    return NextResponse.json(await createTopic(crashCourseRepository, body), { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
