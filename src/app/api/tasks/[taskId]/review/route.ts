import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { reviewSubmission } from '@/modules/tasks/application/use-cases'
import { weekLabel } from '@/modules/tasks/domain/task'

/** Staff mark a student's paper as checked, or ask for it again, with an optional remark. */
export async function POST(req: Request, ctx: { params: Promise<{ taskId: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { taskId } = await ctx.params
    const body = (await req.json()) as { appUserId?: unknown; status?: unknown; remark?: unknown }
    const { task, person, status } = await reviewSubmission(taskRepository, taskId, body, session.user?.id ?? null)
    const who = person.name ?? person.email
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: status === 'checked' ? 'task.checked' : 'task.redo_asked',
      subjectKind: 'weekly_task',
      subjectId: task.id,
      summary: `${status === 'checked' ? 'Checked' : 'Asked for a redo of'} ${task.title} from ${who} (${weekLabel(task.week.startsOn)})`,
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
