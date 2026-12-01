import { normalizeActivity, type ActivityEntry, type ActivityInput } from '../domain/activity'
import type { ActivityRepository } from './ports'

/**
 * Write an audit entry. **Never throws** — a failure here is logged to the
 * server and swallowed.
 *
 * That is a deliberate trade for ordinary bookkeeping (a record was created, a
 * role was changed): losing one line to a transient database hiccup is a far
 * smaller harm than someone's save failing because the audit trail was briefly
 * unavailable. Call it AFTER the change succeeds.
 *
 * ⚠️ It is the WRONG choice for legally or financially sensitive entries (a
 * payment approved, a record deleted for compliance). Those must be written
 * inside the same `prisma.$transaction` as the change they describe, so the
 * change cannot land without its record — use `prisma.activityLog.create` in
 * the transaction directly. Do not reach for this helper there.
 */
export async function recordActivity(
  repo: ActivityRepository,
  input: ActivityInput,
): Promise<void> {
  try {
    await repo.record(normalizeActivity(input))
  } catch (err) {
    console.error('[activity] failed to record', input.action, input.subjectId, err)
  }
}

export async function historyOf(
  repo: ActivityRepository,
  subjectKind: string,
  subjectId: string,
): Promise<ActivityEntry[]> {
  return repo.listForSubject(subjectKind, subjectId)
}

export async function recentActivity(
  repo: ActivityRepository,
  limit = 100,
): Promise<ActivityEntry[]> {
  return repo.listRecent(Math.min(Math.max(limit, 1), 500))
}
