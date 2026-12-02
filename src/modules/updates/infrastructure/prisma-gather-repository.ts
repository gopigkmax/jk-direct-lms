import { prisma } from '@/lib/db'
import type { GatherRepository, PendingNews } from '../application/gather'
import type { Draft } from '../domain/gather'

const pendingSelect = { id: true, kind: true, category: true, title: true, summary: true, link: true, publishedAt: true, source: true } as const
const toPending = (r: Omit<PendingNews, 'kind'> & { kind: string }): PendingNews => ({ ...r, kind: r.kind === 'psc' ? 'psc' : 'affairs' })

/** News gathering's Prisma side: gathered stories in `news_item` (published at once; old 'pending' drafts still reviewable), `news_seen`, `news_source`. */
export class PrismaGatherRepository implements GatherRepository {
  sourceStates() {
    return prisma.newsSource.findMany()
  }

  async claimSource(id: string, now: Date, minAgeMs: number) {
    // First check ever: create the row (skipDuplicates, so a row someone else just made is no error).
    const { count: created } = await prisma.newsSource.createMany({ data: [{ id, checkedAt: now }], skipDuplicates: true })
    if (created > 0) return true
    // The row exists: take it only if its last check is old enough. One UPDATE, so two callers can't both win.
    const { count } = await prisma.newsSource.updateMany({
      where: { id, OR: [{ checkedAt: null }, { checkedAt: { lte: new Date(now.getTime() - minAgeMs) } }] },
      data: { checkedAt: now },
    })
    return count > 0
  }

  async finishSource(id: string, result: { found: number; error: string | null }) {
    await prisma.newsSource.update({ where: { id }, data: result })
  }

  async unseen(urls: string[]) {
    if (!urls.length) return []
    const known = await prisma.newsSeen.findMany({ where: { url: { in: urls } }, select: { url: true } })
    const set = new Set(known.map((k) => k.url))
    return urls.filter((u) => !set.has(u))
  }

  async markSeen(urls: string[]) {
    await prisma.newsSeen.createMany({ data: urls.map((url) => ({ url })), skipDuplicates: true })
  }

  async publishStories(drafts: Draft[]) {
    await prisma.newsItem.createMany({ data: drafts.map((d) => ({ ...d, status: 'published', publishedAt: new Date() })) })
  }

  async listPending(limit: number) {
    const rows = await prisma.newsItem.findMany({ where: { status: 'pending' }, orderBy: { createdAt: 'desc' }, take: limit, select: pendingSelect })
    return rows.map(toPending)
  }

  async findPending(id: string) {
    const row = await prisma.newsItem.findFirst({ where: { id, status: 'pending' }, select: pendingSelect })
    return row ? toPending(row) : null
  }

  async publishDraft(id: string, data: { category: string; title: string; summary: string | null; link: string | null; createdById: string | null }) {
    // publishedAt = now: it reaches the home screen as a fresh story.
    const { count } = await prisma.newsItem.updateMany({ where: { id, status: 'pending' }, data: { ...data, status: 'published', publishedAt: new Date() } })
    return count > 0
  }

  async discardDraft(id: string) {
    // The link stays in news_seen, so the same story is not offered again.
    const { count } = await prisma.newsItem.deleteMany({ where: { id, status: 'pending' } })
    return count > 0
  }
}

export const gatherRepository: GatherRepository = new PrismaGatherRepository()
