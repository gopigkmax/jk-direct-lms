import { prisma } from '@/lib/db'
import type { ActivityEntry, ActivityInput } from '../domain/activity'
import type { ActivityRepository } from '../application/ports'

type Row = {
  id: string
  actorId: string | null
  asUserId: string | null
  action: string
  subjectKind: string
  subjectId: string
  summary: string | null
  detail: unknown
  createdAt: Date
}

function toEntry(row: Row): ActivityEntry {
  return {
    id: row.id,
    actorId: row.actorId,
    asUserId: row.asUserId,
    action: row.action,
    subjectKind: row.subjectKind,
    subjectId: row.subjectId,
    summary: row.summary,
    detail: row.detail ?? null,
    createdAt: row.createdAt,
  }
}

export class PrismaActivityRepository implements ActivityRepository {
  async record(input: ActivityInput): Promise<void> {
    await prisma.activityLog.create({
      data: {
        actorId: input.actorId,
        asUserId: input.asUserId ?? null,
        action: input.action,
        subjectKind: input.subjectKind,
        subjectId: input.subjectId,
        summary: input.summary ?? null,
        // Prisma distinguishes JSON null from "no value"; undefined leaves the
        // column NULL, which is what "no structured detail" means here.
        detail: (input.detail ?? undefined) as never,
      },
    })
  }

  async listForSubject(subjectKind: string, subjectId: string): Promise<ActivityEntry[]> {
    const rows = await prisma.activityLog.findMany({
      where: { subjectKind, subjectId },
      orderBy: { createdAt: 'desc' },
    })
    return rows.map((r) => toEntry(r as Row))
  }

  async listRecent(limit: number): Promise<ActivityEntry[]> {
    const rows = await prisma.activityLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    })
    return rows.map((r) => toEntry(r as Row))
  }
}

export const activityRepository = new PrismaActivityRepository()
