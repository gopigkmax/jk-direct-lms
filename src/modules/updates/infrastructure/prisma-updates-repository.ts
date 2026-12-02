import { prisma } from '@/lib/db'
import type { UpdatesRepository } from '../application/use-cases'
import type { ExamDateEntity, NewsItemEntity, NewsKind } from '../domain/updates'
import { RETIRED_SOURCE_PREFIXES } from '../domain/gather'

const newsSelect = { id: true, kind: true, category: true, title: true, summary: true, link: true, publishedAt: true, source: true } as const
const toNews = (r: Omit<NewsItemEntity, 'kind'> & { kind: string }): NewsItemEntity => ({ ...r, kind: r.kind === 'psc' ? 'psc' : 'affairs' })
const examSelect = { id: true, title: true, place: true, examOn: true, note: true } as const

/** The only place in the updates module that knows about Prisma. */
export class PrismaUpdatesRepository implements UpdatesRepository {
  async listNews(kind: NewsKind, limit: number) {
    // Only published stories, and none from a source we stopped using (see domain/gather SOURCES).
    const rows = await prisma.newsItem.findMany({ where: { kind, status: 'published', OR: [{ source: null }, { AND: RETIRED_SOURCE_PREFIXES.map((p) => ({ NOT: { source: { startsWith: p } } })) }] }, orderBy: { publishedAt: 'desc' }, take: limit, select: newsSelect })
    return rows.map(toNews)
  }

  async addNews(data: Omit<NewsItemEntity, 'id' | 'publishedAt'> & { createdById: string | null }) {
    return toNews(await prisma.newsItem.create({ data, select: newsSelect }))
  }

  async deleteNews(id: string) {
    const { count } = await prisma.newsItem.deleteMany({ where: { id } })
    return count > 0
  }

  listExamDates(from: string) {
    return prisma.examDate.findMany({ where: { examOn: { gte: from } }, orderBy: { examOn: 'asc' }, select: examSelect })
  }

  addExamDate(data: { title: string; place: string | null; examOn: string; note: string | null; createdById: string | null }) {
    return prisma.examDate.create({ data, select: examSelect })
  }

  async replaceSourcedExamDates(source: string, from: string, to: string, days: Array<Omit<ExamDateEntity, 'id'>>) {
    // One transaction: Home never sees the calendar half-replaced. Staff's own dates (source null) are never touched.
    await prisma.$transaction([
      prisma.examDate.deleteMany({ where: { source, examOn: { gte: from, lte: to } } }),
      prisma.examDate.createMany({ data: days.map((d) => ({ ...d, source })) }),
    ])
  }

  async deleteExamDate(id: string) {
    const { count } = await prisma.examDate.deleteMany({ where: { id } })
    return count > 0
  }
}

export const updatesRepository: UpdatesRepository = new PrismaUpdatesRepository()
