/**
 * ACTIVITY LOG domain — pure. Who did what to which record, and when.
 *
 * Client apps get asked, after the fact: who changed this, when, and what was
 * it before? Nothing can answer that unless it was written down at the time, so
 * every app starts with the log rather than bolting it on after the first
 * dispute. Writes are EXPLICIT — a feature calls `recordActivity` for the
 * actions worth a line — not an automatic hook on every Prisma write, which
 * would record noise and could never say WHY something changed.
 *
 * Append-only by design. Nothing in the app updates or deletes an entry.
 */

/** `subject.verb` — read as a sentence: "task.completed", "task_category.archived". */
export type ActivityAction = string

export interface ActivityEntry {
  id: string
  /** `app_user.id` of who did it; null when the system acted with no person behind it. */
  actorId: string | null
  /** `app_user.id` of the person the actor was viewing the app as (a super admin
   *  testing someone's screens) — "Arjun, acting as Seena". Null normally. */
  asUserId: string | null
  action: ActivityAction
  subjectKind: string
  subjectId: string
  /** One human-readable line, safe to render. Never put a secret here. */
  summary: string | null
  detail: unknown
  createdAt: Date
}

export interface ActivityInput {
  actorId: string | null
  asUserId?: string | null
  action: ActivityAction
  subjectKind: string
  subjectId: string
  summary?: string | null
  detail?: unknown
}

const MAX_SUMMARY = 300

/** Trim to what the column and a UI row can hold; an over-long summary must
 *  never be the reason an audit entry goes unwritten. */
export function normalizeActivity(input: ActivityInput): ActivityInput {
  const summary = input.summary?.trim() ?? ''
  return {
    ...input,
    summary: summary ? summary.slice(0, MAX_SUMMARY) : null,
    detail: input.detail ?? null,
  }
}

/** How a history line names who did it: "Arjun", or "Arjun (as Seena)" when a
 *  super admin did it while viewing the app as Seena. Null = the system / unknown. */
export function actorLabel(
  nameOf: (id: string) => string | undefined,
  entry: { actorId: string | null; asUserId?: string | null },
): string | null {
  const actor = entry.actorId ? nameOf(entry.actorId) : undefined
  if (!actor) return null
  return entry.asUserId ? `${actor} (as ${nameOf(entry.asUserId) ?? 'someone'})` : actor
}
