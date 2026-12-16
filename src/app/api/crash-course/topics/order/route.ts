import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { reorderTopics } from '@/modules/crash-course/application/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** The director's order for the topics. */
export async function PUT(req: Request) {
  try {
    await requirePermission('task:manage')
    await reorderTopics(crashCourseRepository, ((await req.json()) as { ids?: unknown }).ids)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
