import { describe, expect, it } from 'vitest'
import { createHmac } from 'node:crypto'
import {
  canSeeNote,
  isNewer,
  noteLink,
  notePush,
  notifyKey,
  parseIntelNote,
  parsePlaceReports,
  signForMetaBuilder,
  type Viewer,
} from './intel-notes'

const raw = {
  id: 41, version: 3, updated_at: '2026-11-07T10:00:00Z', owner_email: 'Musa@TSA.test', visibility: 'owner',
  place: 'creator', place_label: 'Creator', place_resource: 'influencers', place_url: '/influencers?creator=janamr_farma',
  record_id: 'janamr_farma', record_label: 'Jana', title: 'Next video', state: 'live', notify_email: 'musa@tsa.test',
}

const viewer = (email: string, perms: string[]): Viewer => ({ email, can: (p) => perms.includes(p) })

describe('a pushed note', () => {
  it('is parsed with lower-case emails and the delivery-only field kept apart', () => {
    const n = parseIntelNote(raw)
    expect(n.ownerEmail).toBe('musa@tsa.test')
    expect(n.notifyEmail).toBe('musa@tsa.test')
    expect('notify_email' in n.data).toBe(false)
    expect(n.placeResource).toBe('influencers')
  })
  it('is refused when it is not a note', () => {
    expect(() => parseIntelNote(null)).toThrow()
    expect(() => parseIntelNote({ ...raw, id: 0 })).toThrow()
    expect(() => parseIntelNote({ ...raw, updated_at: 'yesterday' })).toThrow()
    expect(() => parseIntelNote({ ...raw, place: '' })).toThrow()
  })
  it('replaces an older copy only', () => {
    const t = new Date('2026-11-07T10:00:00Z')
    expect(isNewer(null, { version: 1, sourceUpdated: t })).toBe(true)
    expect(isNewer({ version: 3, sourceUpdated: t }, { version: 2, sourceUpdated: new Date(t.getTime() + 1) })).toBe(false)
    expect(isNewer({ version: 3, sourceUpdated: t }, { version: 3, sourceUpdated: new Date(t.getTime() + 1) })).toBe(true)
    expect(isNewer({ version: 3, sourceUpdated: t }, { version: 3, sourceUpdated: t })).toBe(false)
  })
})

describe('who sees a note', () => {
  const n = parseIntelNote(raw)
  it('a private note: only its owner, and only with the page', () => {
    expect(canSeeNote(n, viewer('musa@tsa.test', ['influencers']))).toBe(true)
    expect(canSeeNote(n, viewer('MUSA@tsa.test', ['influencers']))).toBe(true)
    expect(canSeeNote(n, viewer('athul@tsa.test', ['influencers']))).toBe(false)
    expect(canSeeNote(n, viewer('musa@tsa.test', ['orders']))).toBe(false)
  })
  it('a shared note: anyone with the page', () => {
    const shared = { ...n, visibility: 'app' as const }
    expect(canSeeNote(shared, viewer('athul@tsa.test', ['influencers']))).toBe(true)
    expect(canSeeNote(shared, viewer('athul@tsa.test', []))).toBe(false)
  })
  it("the agent's own note on the feed: everyone", () => {
    const own = { ...n, ownerEmail: null, visibility: 'app' as const, placeResource: null }
    expect(canSeeNote(own, viewer('anyone@tsa.test', []))).toBe(true)
  })
  it('a removed note: no one', () => {
    expect(canSeeNote({ ...n, state: 'removed' }, viewer('musa@tsa.test', ['influencers']))).toBe(false)
  })
})

describe('buzzing', () => {
  const n = parseIntelNote(raw)
  it('once per version and state', () => {
    expect(notifyKey(n)).toBe('3:live:musa@tsa.test')
    expect(notifyKey({ ...n, state: 'refreshing' })).toBeNull()
    expect(notifyKey({ ...n, notifyEmail: null })).toBeNull()
  })
  it('opens the note on its place', () => {
    expect(notePush(n)).toEqual({ title: 'New note on Jana', body: 'Next video', url: '/influencers?creator=janamr_farma&mb_note=41', tag: 'intel-41' })
    expect(noteLink({ id: 7, data: { place_url: 'https://evil.test/x' } })).toBe('/intelligence?mb_note=7')
    expect(noteLink({ id: 8, data: { place_url: '/influencers?creator={id}', record_id: 'paty makeup' } })).toBe('/influencers?creator=paty+makeup&mb_note=8')
    expect(noteLink({ id: 9, data: { place_url: '/influencers?creator={id}' } })).toBe('/intelligence?mb_note=9')
  })
})

describe('signing calls to MetaBuilder', () => {
  it('matches MetaBuilder: ts.path?query.body', () => {
    const expected = 'sha256=' + createHmac('sha256', 's').update('1.').update('/api/host-intel/241/asks?place=creator').update('.').update('{}').digest('hex')
    expect(signForMetaBuilder('s', '1', '/api/host-intel/241/asks?place=creator', '{}')).toBe(expected)
  })
})

describe('places from the browser', () => {
  it('keeps only well-formed ones and never another site', () => {
    expect(parsePlaceReports({ places: [
      { name: 'creator', label: 'Creator', has_id: true, resource: 'influencers', url: '/influencers?creator=x' },
      { name: 'Bad Name' }, { name: 'feed' }, { name: 'x', url: '//evil.test' }, 'junk',
    ] })).toEqual([
      { name: 'creator', label: 'Creator', has_id: true, resource: 'influencers', url: '/influencers?creator=x' },
      { name: 'x', label: 'x', has_id: false, resource: null, url: null },
    ])
    expect(() => parsePlaceReports({})).toThrow()
  })
})
