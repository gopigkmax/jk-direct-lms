import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { deleteExamPaper } from '@/modules/tasks/application/use-cases'

/** Delete an uploaded paper and its questions from the weekly exam (only before anyone has sat it). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ taskId: string; paperId: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { taskId, paperId } = await ctx.params
    const out = await deleteExamPaper(taskRepository, taskId, paperId)
    if (out.storageKey) {
      const key = out.storageKey
      await (async () => getStorage().deleteObject(key))().catch((err) => console.error('[tasks] could not delete the paper file', key, err))
    }
    await recordActivity(activityRepository, { ...actorIds(session), action: 'task.exam_paper_deleted', subjectKind: 'weekly_task', subjectId: taskId, summary: `Deleted “${out.name}” (${out.deleted} questions) from “${out.task.title}”` })
    return NextResponse.json({ deleted: out.deleted })
  } catch (err) {
    return jsonError(err)
  }
}
