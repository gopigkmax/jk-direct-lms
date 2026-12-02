import { describe, expect, it } from 'vitest'
import { SOURCES, type Draft } from '../domain/gather'
import { FeedFetchError, approveDraft, discardDraft, gatherNews, type GatherRepository, type PendingNews } from './gather'

const feed = (...links: string[]) => `<rss><channel>${links.map((l) => `<item><title>Story ${l}</title><link>https://example.com/${l}</link></item>`).join('')}</channel></rss>`

function fakeRepo() {
  const seen = new Set<string>()
  const checked = new Map<string, Date>()
  const finished: Record<string, { found: number; error: string | null }> = {}
  const drafts: Draft[] = []
  const pending = new Map<string, PendingNews>()
  const repo: GatherRepository = {
    sourceStates: async () => [],
    claimSource: async (id, now, minAge) => {
      const at = checked.get(id)
      if (at && now.getTime() - at.getTime() < minAge) return false
      checked.set(id, now)
      return true
    },
    finishSource: async (id, r) => void (finished[id] = r),
    unseen: async (urls) => urls.filter((u) => !seen.has(u)),
    markSeen: async (urls) => urls.forEach((u) => seen.add(u)),
    publishStories: async (d) => void drafts.push(...d),
    listPending: async () => [...pending.values()],
    findPending: async (id) => pending.get(id) ?? null,
    publishDraft: async (id) => pending.delete(id),
    discardDraft: async (id) => pending.delete(id),
  }
  return { repo, seen, finished, drafts, pending }
}

const keepAll = { triage: async (source: (typeof SOURCES)[number], items: { title: string; link: string }[]) => items.map((i) => ({ kind: source.kind, category: source.fallbackCategory, title: i.title, summary: null, link: i.link, source: source.name })) }
const now = new Date('2026-11-27T10:00:00Z')

describe('gatherNews', () => {
  it('drafts only stories never seen before, and remembers them', async () => {
    const f = fakeRepo()
    f.seen.add('https://example.com/old')
    const res = await gatherNews({ repo: f.repo, feeds: { read: async () => feed('old', 'new') }, triager: keepAll }, now)
    expect(res).toEqual({ checked: SOURCES.length, found: SOURCES.length, failed: [] })
    expect(new Set(f.drafts.map((d) => d.link))).toEqual(new Set(['https://example.com/new']))
    expect(f.seen.has('https://example.com/new')).toBe(true)
  })

  it('skips sources checked recently; a manual check waits only a minute', async () => {
    const f = fakeRepo()
    const deps = { repo: f.repo, feeds: { read: async () => feed('a') }, triager: keepAll }
    await gatherNews(deps, now)
    expect((await gatherNews(deps, new Date(now.getTime() + 5 * 60_000))).checked).toBe(0)
    expect((await gatherNews(deps, new Date(now.getTime() + 5 * 60_000), { manual: true })).checked).toBe(SOURCES.length)
  })

  it('one failing feed is recorded and does not stop the rest', async () => {
    const f = fakeRepo()
    const bad = SOURCES[0]
    const res = await gatherNews(
      { repo: f.repo, feeds: { read: async (url) => (url === bad.url ? Promise.reject(new FeedFetchError('The feed answered HTTP 503')) : feed('x')) }, triager: keepAll },
      now,
    )
    expect(res.failed).toEqual([bad.name])
    expect(res.found).toBe(SOURCES.length - 1)
    expect(f.finished[bad.id]).toEqual({ found: 0, error: 'The feed answered HTTP 503' })
  })

  it('when sorting fails, nothing is marked seen so the next check retries — and the raw error stays private', async () => {
    const f = fakeRepo()
    const res = await gatherNews({ repo: f.repo, feeds: { read: async () => feed('y') }, triager: { triage: async () => Promise.reject(new Error('openai: 500 secret detail')) } }, now)
    expect(res.failed).toHaveLength(SOURCES.length)
    expect(f.seen.size).toBe(0)
    expect(Object.values(f.finished)[0].error).not.toContain('secret')
  })

  it('stories the AI drops are still marked seen, so they are not offered again', async () => {
    const f = fakeRepo()
    await gatherNews({ repo: f.repo, feeds: { read: async () => feed('skip') }, triager: { triage: async () => [] } }, now)
    expect(f.drafts).toHaveLength(0)
    expect(f.seen.has('https://example.com/skip')).toBe(true)
  })
})

describe('approve / discard', () => {
  const draft: PendingNews = { id: 'd1', kind: 'psc', category: 'General', title: 'x', summary: null, link: 'https://www.keralapsc.gov.in/a', publishedAt: now, source: 'Kerala PSC' }

  it('approves with the draft’s own kind, whatever the browser sends', async () => {
    const f = fakeRepo()
    f.pending.set('d1', draft)
    const r = await approveDraft(f.repo, 'd1', { kind: 'affairs', category: 'Rank list', title: 'റാങ്ക് ലിസ്റ്റ്', summary: '', link: draft.link }, 'u1')
    expect(r.kind).toBe('psc')
    expect(f.pending.size).toBe(0)
  })

  it('validates edits like a typed post', async () => {
    const f = fakeRepo()
    f.pending.set('d1', draft)
    await expect(approveDraft(f.repo, 'd1', { category: 'Science', title: 'x' }, null)).rejects.toThrow('choose a category')
  })

  it('a missing or already-handled draft is not found', async () => {
    const f = fakeRepo()
    await expect(approveDraft(f.repo, 'nope', { category: 'General', title: 'x' }, null)).rejects.toThrow('draft not found')
    await expect(discardDraft(f.repo, 'nope')).rejects.toThrow('draft not found')
  })
})
