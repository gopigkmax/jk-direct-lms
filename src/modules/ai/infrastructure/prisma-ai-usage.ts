import 'server-only'
import { prisma } from '@/lib/db'
import type { AiUsageEntry, AiUsageWriter } from '../application/ports'

/** Meters every model call. Failing to record must never fail the person's request. */
export class PrismaAiUsageWriter implements AiUsageWriter {
  async record(entry: AiUsageEntry): Promise<void> {
    try {
      await prisma.aiUsage.create({
        data: {
          feature: entry.feature,
          actorId: entry.actorId,
          model: entry.usage.model,
          inputTokens: entry.usage.inputTokens,
          outputTokens: entry.usage.outputTokens,
          latencyMs: entry.usage.latencyMs,
        },
      })
    } catch (e) {
      console.error('[ai-usage] failed to record', entry.feature, e)
    }
  }
}

export const aiUsageWriter: AiUsageWriter = new PrismaAiUsageWriter()

/** Calls and tokens since a date, per feature and model — for an admin usage view. */
export async function usageSince(since: Date) {
  const rows = await prisma.aiUsage.groupBy({
    by: ['feature', 'model'],
    where: { createdAt: { gte: since } },
    _count: { _all: true },
    _sum: { inputTokens: true, outputTokens: true },
  })
  return rows.map((r) => ({
    feature: r.feature,
    model: r.model,
    calls: r._count._all,
    inputTokens: r._sum.inputTokens ?? 0,
    outputTokens: r._sum.outputTokens ?? 0,
  }))
}
