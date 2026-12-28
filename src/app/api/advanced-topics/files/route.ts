import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { removeFile } from '@/modules/advanced-topics/application/advanced-topics'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'

/** Take back everything that was read from one uploaded file. */
export async function DELETE(req: Request) {
  try {
    const session = await requirePermission('advanced-topic:manage')
    const { filename } = (await req.json()) as { filename?: string }
    const out = await removeFile(advancedTopicsRepository, filename ?? '')
    await recordActivity(activityRepository, { ...actorIds(session), action: 'advanced_topics.file_removed', subjectKind: 'advanced_topics', subjectId: 'main', summary: `Removed ${out.questions} Advanced Topics questions from ${filename}` })
    return NextResponse.json(out)
  } catch (err) {
    return jsonError(err)
  }
}
