import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { keepAliveJson } from '@/lib/keep-alive'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { importPscPapers } from '@/modules/exam-papers/application/psc-import'
import { pscImportDeps } from '@/modules/exam-papers/infrastructure/psc-import-deps'

// Downloading and reading a 100-question paper takes a minute or two.
export const maxDuration = 300

/** Staff: fetch the next new paper from Kerala PSC as a draft. */
export async function POST() {
  try {
    const session = await requirePermission('exam-paper:manage')
    // Minutes of silence would get the connection cut, so the answer is kept alive while the AI reads.
    return keepAliveJson(async () => {
      const out = await importPscPapers(pscImportDeps, 1, session.user?.id ?? null, { retryRejected: true })
      for (const p of out.imported) {
        await recordActivity(activityRepository, { ...actorIds(session), action: 'exam_paper.imported', subjectKind: 'exam_paper', subjectId: p.id, summary: `Imported draft “${p.title}” from Kerala PSC (${p.questions} questions)` })
      }
      return NextResponse.json(out)
    }, jsonError)
  } catch (err) {
    return jsonError(err)
  }
}
