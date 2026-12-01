import { normalizeNewRecord, completeRecord, type RecordEntity } from '../domain/record'
import type { RecordRepository } from './ports'

/**
 * Use-cases orchestrate I/O around pure domain logic. They receive their
 * dependencies (the repository) as arguments — no global singletons — so they're
 * trivially testable with a fake repo. The route handler / server action wires
 * the real Prisma repository in.
 */

export async function listRecords(repo: RecordRepository): Promise<RecordEntity[]> {
  return repo.list()
}

export async function createRecord(
  repo: RecordRepository,
  input: { title: string; notes?: string | null },
): Promise<RecordEntity> {
  // Validate/normalize in the domain, then persist.
  const clean = normalizeNewRecord(input)
  return repo.create(clean)
}

export async function markRecordDone(
  repo: RecordRepository,
  id: string,
): Promise<RecordEntity> {
  const existing = await repo.findById(id)
  if (!existing) throw new Error(`record ${id} not found`)
  return repo.save(completeRecord(existing))
}
