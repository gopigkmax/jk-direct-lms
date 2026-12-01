import type { RecordEntity } from '../domain/record'

/**
 * The port (interface) the application layer depends on. Infrastructure provides
 * the implementation (Prisma); tests provide a fake. The application + domain
 * layers never import Prisma directly — they speak this interface, so use-cases
 * are testable without a database.
 */
export interface RecordRepository {
  list(): Promise<RecordEntity[]>
  findById(id: string): Promise<RecordEntity | null>
  create(data: {
    title: string
    notes: string | null
    status: RecordEntity['status']
  }): Promise<RecordEntity>
  save(record: RecordEntity): Promise<RecordEntity>
}
