import { beforeEach, describe, expect, it } from 'vitest'
import { isNewer, type IntelNoteRow } from '../domain/intel-notes'
import type { MetaBuilderPort, NoteStore, StoredNote } from './ports'
import {
  IntelNotFoundError,
  changeNote,
  listNotes,
  markRead,
  receiveIntelPush,
  resetIntelSyncForTests,
  syncIfDue,
} from './use-cases'

/** An in-memory mirror with the same rules as the Prisma one. */
function fakeStore(): NoteStore & { rows: Map<number, IntelNoteRow & { notifiedKey?: string }>; reads: Map<string, number> } {
  const rows = new Map<number, IntelNoteRow & { notifiedKey?: string }>()
  const reads = new Map<string, number>()
  const stored = (r: IntelNoteRow, email?: string): StoredNote => ({
    id: r.id, version: r.version, ownerEmail: r.ownerEmail, visibility: r.visibility, placeResource: r.placeResource,
    state: r.state, data: r.data, readVersion: email ? (reads.get(`${r.id}|${email}`) ?? null) : null,
  })
  return {
    rows,
    reads,
    async upsertIfNewer(n) {
      const cur = rows.get(n.id)
      if (!isNewer(cur ?? null, n)) return false
      rows.set(n.id, { ...n, notifiedKey: cur?.notifiedKey })
      return true
    },
    async claimNotify(n, key) {
      const cur = rows.get(n.id)
      if (!cur || cur.version !== n.version || cur.sourceUpdated.getTime() !== n.sourceUpdated.getTime() || cur.notifiedKey === key) return false
      cur.notifiedKey = key
      return true
    },
    async get(id) {
      const r = rows.get(id)
      return r ? stored(r) : null
    },
    async listFor(email, f) {
      return [...rows.values()]
        .filter((r) => r.state !== 'removed' && (r.ownerEmail === email || r.visibility === 'app'))
        .filter((r) => !f.place || r.place === f.place)
        .filter((r) => f.recordId === undefined || r.recordId === f.recordId)
        .map((r) => stored(r, email))
    },
    async markRead(id, email, version) {
      reads.set(`${id}|${email}`, version)
    },
    async newestUpdate() {
      return null
    },
  }
}

const note = (over: Record<string, unknown> = {}) => ({
  id: 1, version: 1, updated_at: '2026-11-07T10:00:00Z', owner_email: 'musa@x.test', visibility: 'owner',
  place: 'records', place_resource: 'record:view', state: 'live', title: 'T', body: 'B', evidence: [],
  notify_email: 'musa@x.test', ...over,
})
const viewer = (email: string, perms: string[] = ['record:view']) => ({ email, can: (p: string) => perms.includes(p) })

describe('a pushed note', () => {
  it('is mirrored and buzzes its asker once, never for a stale copy', async () => {
    const store = fakeStore()
    const buzzed: string[] = []
    const buzz = async (email: string) => (buzzed.push(email), 1)
    expect(await receiveIntelPush(store, buzz, { note: note({ version: 3, updated_at: '2026-11-07T12:00:00Z' }) })).toEqual({ stored: true, buzzed: 1 })
    expect(await receiveIntelPush(store, buzz, { note: note({ version: 3, updated_at: '2026-11-07T12:00:00Z' }) })).toEqual({ stored: false, buzzed: 0 })
    expect(await receiveIntelPush(store, buzz, { note: note({ version: 2 }) })).toEqual({ stored: false, buzzed: 0 })
    expect(buzzed).toEqual(['musa@x.test'])
  })
  it('an agent-made note has no one to buzz', async () => {
    const store = fakeStore()
    expect(await receiveIntelPush(store, async () => 1, { note: note({ owner_email: null, notify_email: null, visibility: 'app' }) })).toEqual({ stored: true, buzzed: 0 })
  })
})

describe('who sees what', () => {
  let store: ReturnType<typeof fakeStore>
  beforeEach(async () => {
    store = fakeStore()
    await receiveIntelPush(store, async () => 0, { note: note() })
    await receiveIntelPush(store, async () => 0, { note: note({ id: 2, visibility: 'app' }) })
  })
  it('private to its owner, shared to anyone with the page, nothing without it', async () => {
    expect((await listNotes(store, viewer('musa@x.test'))).map((n) => n.id).sort()).toEqual([1, 2])
    expect((await listNotes(store, viewer('athul@x.test'))).map((n) => n.id)).toEqual([2])
    expect(await listNotes(store, viewer('athul@x.test', []))).toEqual([])
  })
  it('unread until opened, and again at a new version', async () => {
    const v = viewer('musa@x.test')
    expect((await listNotes(store, v)).find((n) => n.id === 1)?.unread).toBe(true)
    await markRead(store, v, 1)
    expect((await listNotes(store, v)).find((n) => n.id === 1)?.unread).toBe(false)
    await receiveIntelPush(store, async () => 0, { note: note({ version: 2, updated_at: '2026-11-07T11:00:00Z' }) })
    expect((await listNotes(store, v)).find((n) => n.id === 1)?.unread).toBe(true)
  })
  it("someone else's private note is not there to change", async () => {
    const mb: MetaBuilderPort = { call: async () => ({ note: note() }) }
    await expect(changeNote(store, mb, viewer('athul@x.test'), 1, 'react', { reaction: 'useful' })).rejects.toBeInstanceOf(IntelNotFoundError)
    await expect(markRead(store, viewer('athul@x.test'), 1)).rejects.toBeInstanceOf(IntelNotFoundError)
  })
})

describe('changes go to MetaBuilder as the person', () => {
  it('passes only the allowed fields and mirrors the answer', async () => {
    const store = fakeStore()
    await receiveIntelPush(store, async () => 0, { note: note() })
    const sent: unknown[] = []
    const mb: MetaBuilderPort = {
      call: async (_m, path, body) => (sent.push([path, body]), { note: note({ visibility: 'app', updated_at: '2026-11-07T10:05:00Z' }) }),
    }
    const out = await changeNote(store, mb, viewer('musa@x.test'), 1, 'visibility', { visibility: 'app', evil: 'x' })
    expect(sent).toEqual([['/notes/1/visibility', { email: 'musa@x.test', visibility: 'app' }]])
    expect(out.note.visibility).toBe('app')
  })
  it('refuses an unknown change and a form the app does not offer', async () => {
    const store = fakeStore()
    await receiveIntelPush(store, async () => 0, { note: note({ action: { name: 'create_brief', payload: {} } }) })
    const mb: MetaBuilderPort = { call: async () => ({ note: note() }) }
    await expect(changeNote(store, mb, viewer('musa@x.test'), 1, 'dance', {})).rejects.toThrow('No such change')
    await expect(changeNote(store, mb, viewer('musa@x.test'), 1, 'accept', {})).rejects.toThrow('no form')
  })
})

describe('sync', () => {
  it('declares the forms once and heals missed pushes, at most hourly', async () => {
    resetIntelSyncForTests()
    const store = fakeStore()
    const calls: string[] = []
    const mb: MetaBuilderPort = {
      call: async (method, path) => {
        calls.push(`${method} ${path}`)
        return path.startsWith('/notes') ? { notes: [note({ id: 9 }), { junk: true }] } : { ok: true }
      },
    }
    expect(await syncIfDue(store, mb, 10_000_000)).toBe(1)
    expect(await syncIfDue(store, mb, 10_000_000 + 60_000)).toBe(0)
    expect(calls).toEqual(['POST /register', 'GET /notes'])
    expect(store.rows.has(9)).toBe(true)
  })
})
