import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { createRecord, listRecords, markRecordDone } from '../application/use-cases'
import { recordRepository } from './prisma-record-repository'
import { prisma } from '@/lib/db'

/**
 * Integration test — exercises the use-cases against a REAL Postgres through the
 * Prisma repository. Skipped unless RUN_DB_TESTS=1 (so the default `npm test` /
 * CI typecheck pass don't need a database). The CI `migrations` job sets it.
 *
 * Pattern: test the highest-risk code (anything that writes) against a real DB,
 * keep everything else as fast pure/fake-repo tests.
 */
const runDb = process.env.RUN_DB_TESTS === '1'

describe.skipIf(!runDb)('PrismaRecordRepository (integration)', () => {
  beforeAll(async () => {
    await prisma.record.deleteMany()
  })
  afterAll(async () => {
    await prisma.record.deleteMany()
  })

  it('round-trips create → list → complete', async () => {
    const created = await createRecord(recordRepository, { title: 'Integration', notes: 'n' })
    expect(created.id).toBeTruthy()

    const all = await listRecords(recordRepository)
    expect(all.map((r) => r.title)).toContain('Integration')

    const done = await markRecordDone(recordRepository, created.id)
    expect(done.status).toBe('done')
  })
})
