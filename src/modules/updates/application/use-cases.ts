import {
  UpdateNotFoundError,
  normalizeExamDate,
  normalizeNews,
  type ExamDateEntity,
  type NewsItemEntity,
  type NewsKind,
} from '../domain/updates'

export interface UpdatesRepository {
  listNews(kind: NewsKind, limit: number): Promise<NewsItemEntity[]>
  addNews(data: Omit<NewsItemEntity, 'id' | 'publishedAt'> & { createdById: string | null }): Promise<NewsItemEntity>
  /** False when there was no such item. */
  deleteNews(id: string): Promise<boolean>
  /** Exams from `from` onwards, soonest first. */
  listExamDates(from: string): Promise<ExamDateEntity[]>
  addExamDate(data: Omit<ExamDateEntity, 'id'> & { createdById: string | null }): Promise<ExamDateEntity>
  /** Replace the dates `source` filled in between `from` and `to` (inclusive) with `days`. Never touches staff's own. */
  replaceSourcedExamDates(source: string, from: string, to: string, days: Array<Omit<ExamDateEntity, 'id'>>): Promise<void>
  deleteExamDate(id: string): Promise<boolean>
}

/** What the home screen shows: the latest PSC news, the latest current affairs, and the coming exams. */
export async function getHomeUpdates(repo: UpdatesRepository, today: string) {
  const [psc, affairs, exams] = await Promise.all([repo.listNews('psc', 12), repo.listNews('affairs', 18), repo.listExamDates(today)])
  return { psc, affairs, exams }
}

export async function postNews(repo: UpdatesRepository, input: Record<string, unknown>, createdById: string | null) {
  return repo.addNews({ ...normalizeNews(input), createdById })
}

export async function removeNews(repo: UpdatesRepository, id: string) {
  if (!(await repo.deleteNews(id))) throw new UpdateNotFoundError('update')
}

export async function addExamDate(repo: UpdatesRepository, input: Record<string, unknown>, today: string, createdById: string | null) {
  return repo.addExamDate({ ...normalizeExamDate(input, today), createdById })
}

export async function removeExamDate(repo: UpdatesRepository, id: string) {
  if (!(await repo.deleteExamDate(id))) throw new UpdateNotFoundError('exam date')
}
