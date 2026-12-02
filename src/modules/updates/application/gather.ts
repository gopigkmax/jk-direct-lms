import { RECHECK_AFTER_MS, SOURCES, freshItems, parseRss, type Draft, type FeedItem, type NewsSourceDef } from '../domain/gather'
import { UpdateNotFoundError, normalizeNews, type NewsItemEntity } from '../domain/updates'

/** Fetches a feed's XML. Throws `FeedFetchError` with a message safe to show staff. */
export interface FeedReader {
  read(url: string): Promise<string>
}

/** Turns new feed stories into drafts (AI when configured, otherwise as-is). */
export interface NewsTriager {
  triage(source: NewsSourceDef, items: FeedItem[]): Promise<Draft[]>
}

export interface PendingNews extends NewsItemEntity {
  source: string | null
}

export interface SourceState {
  id: string
  checkedAt: Date | null
  found: number
  error: string | null
}

export interface GatherRepository {
  sourceStates(): Promise<SourceState[]>
  /**
   * Take this source for a check if nobody checked it within `minAgeMs` — true
   * when we got it. Stamps `checkedAt = now` at once, so two callers never check
   * the same feed together.
   */
  claimSource(id: string, now: Date, minAgeMs: number): Promise<boolean>
  finishSource(id: string, result: { found: number; error: string | null }): Promise<void>
  /** Of these links, the ones never looked at before. */
  unseen(urls: string[]): Promise<string[]>
  markSeen(urls: string[]): Promise<void>
  /** Puts gathered stories straight on the home screen (status 'published', dated now). */
  publishStories(drafts: Draft[]): Promise<void>
  listPending(limit: number): Promise<PendingNews[]>
  findPending(id: string): Promise<PendingNews | null>
  /** Publishes a pending draft with its final wording. False when there is no such pending draft. */
  publishDraft(id: string, data: Pick<NewsItemEntity, 'category' | 'title' | 'summary' | 'link'> & { createdById: string | null }): Promise<boolean>
  /** False when there is no such pending draft. */
  discardDraft(id: string): Promise<boolean>
}

export class FeedFetchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FeedFetchError'
  }
}

export interface GatherDeps {
  repo: GatherRepository
  feeds: FeedReader
  triager: NewsTriager
}

export interface GatherResult {
  /** Sources actually checked this time (the rest were checked recently). */
  checked: number
  /** New stories published to the home screen. */
  found: number
  failed: string[]
}

/** A staff "Check now" may re-check a source after a minute; the timer waits the full interval. */
export const MANUAL_MIN_AGE_MS = 60_000

/**
 * Check every due source and publish its new stories straight to the home screen (no approval step).
 * One source failing never stops the others; its error is kept for staff to see.
 * A story is marked seen only once it is saved, so a failed check retries it.
 */
export async function gatherNews(deps: GatherDeps, now: Date, { manual = false } = {}): Promise<GatherResult> {
  const minAge = manual ? MANUAL_MIN_AGE_MS : RECHECK_AFTER_MS
  const results = await Promise.all(
    SOURCES.map(async (source) => {
      if (!(await deps.repo.claimSource(source.id, now, minAge))) return null
      try {
        const items = freshItems(parseRss(await deps.feeds.read(source.url)), now)
        const fresh = new Set(await deps.repo.unseen(items.map((i) => i.link)))
        const todo = items.filter((i) => fresh.has(i.link))
        const drafts = todo.length ? await deps.triager.triage(source, todo) : []
        if (drafts.length) await deps.repo.publishStories(drafts)
        if (todo.length) await deps.repo.markSeen(todo.map((i) => i.link))
        await deps.repo.finishSource(source.id, { found: drafts.length, error: null })
        return { found: drafts.length, failed: null }
      } catch (err) {
        const error = err instanceof FeedFetchError ? err.message : 'Could not sort the new stories — will try again next check'
        if (!(err instanceof FeedFetchError)) console.error(`[news-gather] ${source.id}`, err)
        await deps.repo.finishSource(source.id, { found: 0, error })
        return { found: 0, failed: source.name }
      }
    }),
  )
  const done = results.filter((r) => r !== null)
  return {
    checked: done.length,
    found: done.reduce((n, r) => n + r.found, 0),
    failed: done.flatMap((r) => (r.failed ? [r.failed] : [])),
  }
}

/** Staff approve a draft, after any edits; it goes to the home screen as just published. */
export async function approveDraft(repo: GatherRepository, id: string, input: Record<string, unknown>, by: string | null) {
  const draft = await repo.findPending(id)
  if (!draft) throw new UpdateNotFoundError('draft')
  // The kind is the draft's own — edits may change the wording and category, never move it between boxes.
  const { category, title, summary, link } = normalizeNews({ ...input, kind: draft.kind })
  if (!(await repo.publishDraft(id, { category, title, summary, link, createdById: by }))) throw new UpdateNotFoundError('draft')
  return { id, kind: draft.kind, title }
}

export async function discardDraft(repo: GatherRepository, id: string) {
  if (!(await repo.discardDraft(id))) throw new UpdateNotFoundError('draft')
}

/** What the review panel shows: drafts waiting, and how each source last went. */
export async function getReview(repo: GatherRepository) {
  const [pending, states] = await Promise.all([repo.listPending(60), repo.sourceStates()])
  const byId = new Map(states.map((s) => [s.id, s]))
  const sources = SOURCES.map((s) => ({ id: s.id, name: s.name, kind: s.kind, checkedAt: byId.get(s.id)?.checkedAt ?? null, error: byId.get(s.id)?.error ?? null }))
  return { pending, sources }
}
