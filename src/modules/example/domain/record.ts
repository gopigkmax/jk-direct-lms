/**
 * EXAMPLE domain — pure business logic, ZERO I/O (no Prisma, no HTTP, no env).
 *
 * This is the cheapest layer to test, so push logic down into it. The reference
 * slice models a trivial "record" with an open→done lifecycle just to show the
 * shape. Delete it and model your real domain the same way.
 */

export type RecordStatus = 'open' | 'done'

export interface RecordEntity {
  id: string
  title: string
  notes: string | null
  status: RecordStatus
  createdAt: Date
  updatedAt: Date
}

/** Fields a caller may supply when creating a record. */
export interface NewRecordInput {
  title: string
  notes?: string | null
}

export class RecordValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RecordValidationError'
  }
}

const MAX_TITLE = 200

/**
 * Validate + normalize creation input. Pure: throws on invalid input, returns a
 * clean value object otherwise. Persistence concerns (ids, timestamps) belong to
 * the infrastructure layer, not here.
 */
export function normalizeNewRecord(input: NewRecordInput): {
  title: string
  notes: string | null
  status: RecordStatus
} {
  const title = input.title?.trim() ?? ''
  if (title.length === 0) {
    throw new RecordValidationError('title is required')
  }
  if (title.length > MAX_TITLE) {
    throw new RecordValidationError(`title must be ${MAX_TITLE} characters or fewer`)
  }
  const notes = input.notes?.trim() ? input.notes.trim() : null
  return { title, notes, status: 'open' }
}

/** Pure state transition. Idempotent: completing a done record is a no-op. */
export function completeRecord(record: RecordEntity): RecordEntity {
  if (record.status === 'done') return record
  return { ...record, status: 'done' }
}
