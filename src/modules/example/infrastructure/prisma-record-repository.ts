import { prisma } from '@/lib/db'
import type { RecordRepository } from '../application/ports'
import type { RecordEntity, RecordStatus } from '../domain/record'

/**
 * Prisma implementation of the RecordRepository port. This is the ONLY place in
 * the example module that knows about Prisma. It maps the persistence row to the
 * domain entity (here a near-identity map; in a real module this is where an
 * anti-corruption mapping would live).
 */

type Row = {
  id: string
  title: string
  notes: string | null
  status: string
  createdAt: Date
  updatedAt: Date
}

function toEntity(row: Row): RecordEntity {
  return { ...row, status: row.status as RecordStatus }
}

export class PrismaRecordRepository implements RecordRepository {
  async list(): Promise<RecordEntity[]> {
    const rows = await prisma.record.findMany({ orderBy: { createdAt: 'desc' } })
    return rows.map(toEntity)
  }

  async findById(id: string): Promise<RecordEntity | null> {
    const row = await prisma.record.findUnique({ where: { id } })
    return row ? toEntity(row) : null
  }

  async create(data: {
    title: string
    notes: string | null
    status: RecordStatus
  }): Promise<RecordEntity> {
    const row = await prisma.record.create({ data })
    return toEntity(row)
  }

  async save(record: RecordEntity): Promise<RecordEntity> {
    const row = await prisma.record.update({
      where: { id: record.id },
      data: { title: record.title, notes: record.notes, status: record.status },
    })
    return toEntity(row)
  }
}

/** Convenience singleton for wiring into route handlers / server actions. */
export const recordRepository = new PrismaRecordRepository()
