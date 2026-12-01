import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { recordRepository } from '@/modules/example/infrastructure/prisma-record-repository'
import { listRecords, createRecord } from '@/modules/example/application/use-cases'

/**
 * Thin HTTP transport. No business logic here: authenticate, AUTHORIZE, parse,
 * delegate to an application use-case, record it, shape the response. Errors go
 * through `jsonError` (…ValidationError → 400, unknown → a logged, generic 500).
 *
 * This is also the reference for permission-gating a feature: reading requires
 * `record:view`; creating requires the `record:create` permission (which
 * includes `record:view`) (declared in
 * src/modules/access/permissions.ts). Swap these for your own permission when you
 * build a real feature — the UI reflects it via session.can() (see the page).
 */

export async function GET() {
  try {
    await requirePermission('record:view')
    const records = await listRecords(recordRepository)
    return NextResponse.json(records)
  } catch (err) {
    return jsonError(err)
  }
}

export async function POST(req: Request) {
  try {
    const session = await requirePermission('record:create')
    const body = (await req.json()) as { title?: string; notes?: string | null }
    const record = await createRecord(recordRepository, {
      title: body.title ?? '',
      notes: body.notes ?? null,
    })
    // The audit trail — one explicit line per action worth answering "who did this?".
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'record.created',
      subjectKind: 'record',
      subjectId: record.id,
      summary: `Created “${record.title}”`,
    })
    return NextResponse.json(record, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
