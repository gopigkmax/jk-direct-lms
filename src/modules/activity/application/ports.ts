import type { ActivityEntry, ActivityInput } from '../domain/activity'

export interface ActivityRepository {
  record(input: ActivityInput): Promise<void>
  /** The history of one record — "everything that happened to this task". */
  listForSubject(subjectKind: string, subjectId: string): Promise<ActivityEntry[]>
  /** The newest entries across everything, for an admin audit view. */
  listRecent(limit: number): Promise<ActivityEntry[]>
}
