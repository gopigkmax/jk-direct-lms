import { askForObject } from '@/modules/ai/application/use-cases'
import { LlmContentFilterError } from '@/modules/ai/application/ports'
import { askAroundRefusals } from '@/modules/ai/domain/pieces'
import { aiConfigured, llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import { FeedFetchError, type FeedReader, type GatherDeps, type NewsTriager } from '../application/gather'
import { TriageSchema, affairsWithoutAi, draftsFromTriage, draftsWithoutAi, triagePrompt } from '../domain/gather'
import { gatherRepository } from './prisma-gather-repository'

const MAX_FEED_BYTES = 2_000_000

/** Plain HTTP fetch of a public RSS feed, with a timeout and a size cap. */
export const httpFeedReader: FeedReader = {
  async read(url) {
    let res: Response
    try {
      res = await fetch(url, {
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; JKDirectNewsReader/1.0)', accept: 'application/rss+xml, application/xml, text/xml' },
        signal: AbortSignal.timeout(15_000),
        cache: 'no-store',
      })
    } catch {
      throw new FeedFetchError('Could not reach the feed — will try again next check')
    }
    if (!res.ok) throw new FeedFetchError(`The feed answered HTTP ${res.status}`)
    const text = await res.text()
    if (text.length > MAX_FEED_BYTES) throw new FeedFetchError('The feed was unexpectedly large')
    return text
  },
}

/**
 * AI keeps what matters and rewrites it in our words. With no AI key, stories
 * go to Home with their own headlines: PSC updates as-is, current affairs minus
 * the obvious noise (courtesies, condolences, routine meetings) — so the box is
 * never empty while the key is missing.
 */
export const newsTriager: NewsTriager = {
  async triage(source, items) {
    if (!aiConfigured()) return source.kind === 'psc' ? draftsWithoutAi(source, items) : affairsWithoutAi(source, items)
    // One grim story must not lose the whole feed: the one the filter refuses is left out.
    return askAroundRefusals(
      items,
      async (some) => {
        const { system, user } = triagePrompt(source.kind, source.name, some)
        const { data } = await askForObject({ llm, usage: aiUsageWriter }, { feature: 'news_gather', actorId: null }, { system, user, schema: TriageSchema, name: 'news_triage' })
        return draftsFromTriage(source, some, data)
      },
      (err) => err instanceof LlmContentFilterError,
      () => [],
    )
  },
}

export const gatherDeps: GatherDeps = { repo: gatherRepository, feeds: httpFeedReader, triager: newsTriager }
