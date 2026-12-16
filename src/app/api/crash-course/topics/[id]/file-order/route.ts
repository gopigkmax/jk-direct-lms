import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { reorderFiles } from '@/modules/crash-course/application/crash-course'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'

/** The order a topic asks its uploaded files in. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission('task:manage')
    const { id } = await params
    await reorderFiles(crashCourseRepository, id, ((await req.json()) as { files?: unknown }).files)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
