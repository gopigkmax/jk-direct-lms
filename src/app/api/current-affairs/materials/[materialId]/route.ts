import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { removeMonthlyMaterial } from '@/modules/tasks/application/monthly-exam'
import { TaskNotFoundError } from '@/modules/tasks/domain/task'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

/** Open a notes file: a short-lived link straight to the bucket. */
export async function GET(req: Request, ctx: { params: Promise<{ materialId: string }> }) {
  try {
    await requirePermission('task:view')
    const { materialId } = await ctx.params
    const m = await monthlyExamRepository.findMaterial(materialId)
    if (!m) throw new TaskNotFoundError('file')
    // The local dev store hands back a relative URL; a bucket hands back an absolute one.
    return NextResponse.redirect(new URL(await getStorage().presignDownload(m.storageKey), req.url))
  } catch (err) {
    return jsonError(err)
  }
}

/** Take a file off the notes list. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ materialId: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { materialId } = await ctx.params
    const m = await removeMonthlyMaterial(monthlyExamRepository, materialId)
    await getStorage().deleteObject(m.storageKey).catch(() => undefined)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'current_affairs.material_removed', subjectKind: 'monthly_exam', subjectId: m.examId, summary: `Removed “${m.title}” from current affairs notes` })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
