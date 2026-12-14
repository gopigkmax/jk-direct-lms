import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { confirmUpload } from '@/modules/storage/application/uploads'
import { addMonthlyMaterial, monthlyMaterialFolder } from '@/modules/tasks/application/monthly-exam'
import { TaskValidationError } from '@/modules/tasks/domain/task'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

/** Step 2: the file is in the bucket; check its real size and list it in the month's notes. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('task:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { key?: string; title?: string; filename?: string; contentType?: string }
    const key = body.key ?? ''
    // Checked before the bucket is touched: confirmUpload deletes an oversize object.
    if (!key.startsWith(monthlyMaterialFolder(id) + '/')) throw new TaskValidationError('that upload does not belong to this month')
    const contentType = body.contentType ?? ''
    const { bytes } = await confirmUpload(getStorage(), key, contentType)
    const m = await addMonthlyMaterial(monthlyExamRepository, id, { storageKey: key, title: body.title, filename: body.filename, contentType, bytes })
    await recordActivity(activityRepository, { ...actorIds(session), action: 'current_affairs.material_added', subjectKind: 'monthly_exam', subjectId: id, summary: `Uploaded “${m.title}” to current affairs notes` })
    return NextResponse.json({ id: m.id }, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
