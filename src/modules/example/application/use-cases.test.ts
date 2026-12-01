import { describe, it, expect, beforeEach } from 'vitest'
import { listRecords, createRecord, markRecordDone } from './use-cases'
import type { RecordRepository } from './ports'
import type { RecordEntity } from '../domain/record'

/**
 * Use-case tests run against an in-memory fake repository — no database. This is
 * the pattern for testing application logic: implement the port, not Prisma.
 */
class FakeRecordRepository implements RecordRepository {
  private rows: RecordEntity[] = []
  private seq = 0

  async list() {
    return [...this.rows]
  }
  async findById(id: string) {
    return this.rows.find((r) => r.id === id) ?? null
  }
  async create(data: { title: string; notes: string | null; status: RecordEntity['status'] }) {
    const row: RecordEntity = {
      id: `r${++this.seq}`,
      ...data,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    }
    this.rows.push(row)
    return row
  }
  async save(record: RecordEntity) {
    this.rows = this.rows.map((r) => (r.id === record.id ? record : r))
    return record
  }
}

describe('example use-cases', () => {
  let repo: FakeRecordRepository
  beforeEach(() => {
    repo = new FakeRecordRepository()
  })

  it('creates then lists a record', async () => {
    await createRecord(repo, { title: 'First' })
    const all = await listRecords(repo)
    expect(all).toHaveLength(1)
    expect(all[0].title).toBe('First')
    expect(all[0].status).toBe('open')
  })

  it('rejects invalid input before persisting', async () => {
    await expect(createRecord(repo, { title: '' })).rejects.toThrow()
    expect(await listRecords(repo)).toHaveLength(0)
  })

  it('marks a record done', async () => {
    const created = await createRecord(repo, { title: 'x' })
    const done = await markRecordDone(repo, created.id)
    expect(done.status).toBe('done')
  })
})
