import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { deleteMonthlyExam } from '@/modules/tasks/application/monthly-exam'
import { monthLabel } from '@/modules/tasks/domain/monthly-exam'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

/** Remove a month set up by mistake (only before anyone has started it). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id } = await ctx.params
    const { month, keys } = await deleteMonthlyExam(monthlyExamRepository, id)
    await Promise.all(keys.map((k) => getStorage().deleteObject(k).catch(() => undefined)))
    await recordActivity(activityRepository, { ...actorIds(session), action: 'current_affairs.exam_removed', subjectKind: 'monthly_exam', subjectId: id, summary: `Removed the ${monthLabel(month)} current affairs exam` })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
