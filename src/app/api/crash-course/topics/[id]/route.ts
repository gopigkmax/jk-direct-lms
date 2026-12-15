import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { deleteTopic, updateTopic } from '@/modules/crash-course/application/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** Rename a topic or change its time limit. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission('task:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { title?: string; durationMinutes?: number }
    await updateTopic(crashCourseRepository, id, body)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}

/** Remove a topic (only before anyone has started it). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission('task:manage')
    const { id } = await ctx.params
    await deleteTopic(crashCourseRepository, id)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
