import 'server-only'
import { prisma } from '@/lib/db'
import type { CompanionRepository } from '../application/ports'
import type { CompanionAuthor, CompanionKind, CompanionMessageEntity } from '../domain/companion'
import type { Prisma } from '@/generated/prisma/client'

type Row = {
  id: string
  appUserId: string
  author: string
  kind: string
  body: string
  data: unknown
  usedAi: boolean
  createdAt: Date
}

const toEntity = (r: Row): CompanionMessageEntity => ({
  ...r,
  author: r.author as CompanionAuthor,
  kind: r.kind as CompanionKind,
})

export const companionRepository: CompanionRepository = {
  async listRecent(appUserId, limit) {
    const rows = await prisma.companionMessage.findMany({
      where: { appUserId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    })
    return rows.reverse().map(toEntity)
  },
  async add(m) {
    const row = await prisma.companionMessage.create({
      data: {
        appUserId: m.appUserId,
        author: m.author,
        kind: m.kind,
        body: m.body,
        data: m.data == null ? undefined : (m.data as Prisma.InputJsonValue),
        usedAi: m.usedAi ?? false,
      },
    })
    return toEntity(row)
  },
  countAiSince(appUserId, since) {
    return prisma.companionMessage.count({
      where: { appUserId, usedAi: true, createdAt: { gte: since } },
    })
  },
  async lastOfKind(appUserId, kind) {
    const row = await prisma.companionMessage.findFirst({
      where: { appUserId, kind },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    })
    return row?.createdAt ?? null
  },
}
