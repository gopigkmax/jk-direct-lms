import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { gatherNews } from '@/modules/updates/application/gather'
import { gatherDeps } from '@/modules/updates/infrastructure/news-sources'
import { syncExamProgramme } from '@/modules/updates/application/exam-programme'
import { programmeDeps } from '@/modules/updates/infrastructure/psc-exam-programme'
import { dateInIst } from '@/modules/tasks/domain/task'

/**
 * Staff check the feeds for new stories. `{ manual: true }` = the "Check now"
 * button (re-checks anything not checked in the last minute); without it, only
 * sources that are due — what the review panel does by itself when it opens.
 */
export async function POST(req: Request) {
  try {
    await requirePermission('update:manage')
    const body = (await req.json().catch(() => ({}))) as { manual?: unknown }
    const now = new Date()
    const manual = body.manual === true
    const [news, exams] = await Promise.all([gatherNews(gatherDeps, now, { manual }), syncExamProgramme(programmeDeps, dateInIst(now), now, { force: manual })])
    return NextResponse.json({ ...news, exams })
  } catch (err) {
    return jsonError(err)
  }
}
