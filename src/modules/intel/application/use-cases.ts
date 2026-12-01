/**
 * MetaBuilder Intelligence — what the app does with notes. Depends only on ports, so
 * every rule here is tested with fakes (use-cases.test.ts).
 *
 * MetaBuilder owns the notes and pushes each change; the app mirrors them, shows each
 * person only what they may see, and passes their actions back to MetaBuilder as them.
 * Contract: MetaBuilder docs/design/intel-notes.md.
 */
import {
  canSeeNote,
  notePush,
  notifyKey,
  parseIntelNote,
  type PlaceReport,
  type Viewer,
} from '../domain/intel-notes'
import { INTEL_ACTIONS } from './actions'
import type { Buzz, MetaBuilderPort, NoteStore, StoredNote } from './ports'

export class IntelNotFoundError extends Error {
  override name = 'IntelNotFoundError'
}
/** MetaBuilder refused (too soon, not theirs…): its words are shown to the person. */
export class IntelConflictError extends Error {
  override name = 'IntelConflictError'
}
export class IntelValidationError extends Error {
  override name = 'IntelValidationError'
}
export class IntelForbiddenError extends Error {
  override name = 'IntelForbiddenError'
}

export interface NoteView {
  id: number
  version: number
  unread: boolean
  mine: boolean
  note: Record<string, unknown>
}

function view(row: StoredNote, email: string): NoteView {
  return {
    id: row.id,
    version: row.version,
    unread: row.readVersion === null || row.readVersion < row.version,
    mine: row.ownerEmail !== null && row.ownerEmail === email,
    note: row.data,
  }
}

const norm = (email: string) => email.trim().toLowerCase()

/** A note pushed by MetaBuilder: mirror it, and buzz whoever it says is waiting for it. */
export async function receiveIntelPush(store: NoteStore, buzz: Buzz, json: unknown): Promise<{ stored: boolean; buzzed: number }> {
  const note = parseIntelNote((json as { note?: unknown } | null)?.note)
  const stored = await store.upsertIfNewer(note)
  const key = notifyKey(note)
  if (!key || !note.notifyEmail) return { stored, buzzed: 0 }
  if (!(await store.claimNotify(note, key))) return { stored, buzzed: 0 }
  const delivered = await buzz(note.notifyEmail, notePush(note)).catch(() => 0)
  return { stored, buzzed: delivered }
}

export async function listNotes(store: NoteStore, viewer: Viewer, filter: { place?: string; recordId?: string } = {}): Promise<NoteView[]> {
  const email = norm(viewer.email)
  const rows = await store.listFor(email, {
    place: filter.place,
    ...(filter.place && filter.recordId !== undefined ? { recordId: filter.recordId || null } : {}),
  })
  return rows.filter((r) => canSeeNote(r, viewer)).map((r) => view(r, email))
}

async function visible(store: NoteStore, viewer: Viewer, id: number): Promise<StoredNote> {
  const row = await store.get(id)
  if (!row || !canSeeNote(row, viewer)) throw new IntelNotFoundError('No such note.')
  return row
}

export async function markRead(store: NoteStore, viewer: Viewer, id: number): Promise<void> {
  const row = await visible(store, viewer, id)
  await store.markRead(id, norm(viewer.email), row.version)
}

const OPS = new Set(['react', 'refresh', 'repeat', 'visibility', 'accept', 'remove'])

/** A person's change to a note, made in MetaBuilder as them; the mirror follows at once. */
export async function changeNote(
  store: NoteStore,
  mb: MetaBuilderPort,
  viewer: Viewer,
  id: number,
  op: string,
  body: Record<string, unknown>,
): Promise<NoteView> {
  if (!OPS.has(op)) throw new IntelNotFoundError(`No such change: ${op}.`)
  const row = await visible(store, viewer, id)
  if (op === 'accept') {
    // A note's button opens one of this app's forms; saving it needs what the form needs.
    const name = (row.data as { action?: { name?: string } }).action?.name
    const spec = INTEL_ACTIONS.find((a) => a.name === name)
    if (!spec) throw new IntelConflictError('This note has no form to save.')
    if (spec.permission && !viewer.can(spec.permission)) throw new IntelForbiddenError("You don't have permission to do that.")
  }
  const sent: Record<string, unknown> = { email: viewer.email }
  for (const key of ['reaction', 'reason', 'on', 'visibility']) if (key in body) sent[key] = body[key]
  const answer = await mb.call('POST', `/notes/${id}/${op}`, sent)
  await store.upsertIfNewer(parseIntelNote(answer?.note))
  const fresh = await store.listFor(norm(viewer.email), {}).then((all) => all.find((n) => n.id === id))
  return fresh ? view(fresh, norm(viewer.email)) : view({ ...row, data: (answer?.note ?? {}) as Record<string, unknown> }, norm(viewer.email))
}

/** A one-tap ask on a place (a record's page, or a page). */
export async function askNote(store: NoteStore, mb: MetaBuilderPort, viewer: Viewer, body: Record<string, unknown>): Promise<NoteView> {
  const answer = await mb.call('POST', '/asks', {
    email: viewer.email,
    place: String(body.place ?? ''),
    record_id: body.record_id ?? null,
    record_label: body.record_label ?? null,
    text: body.text ?? '',
  })
  const note = parseIntelNote(answer?.note)
  await store.upsertIfNewer(note)
  return { id: note.id, version: note.version, unread: false, mine: true, note: note.data }
}

export async function askSuggestions(mb: MetaBuilderPort, place: string): Promise<{ text: string; done_for: string[]; times: number }[]> {
  if (!/^[a-z][a-z0-9_]{0,47}$/.test(place)) throw new IntelValidationError('place is required.')
  const answer = await mb.call('GET', `/asks?place=${encodeURIComponent(place)}`)
  return Array.isArray(answer?.asks) ? (answer.asks as { text: string; done_for: string[]; times: number }[]) : []
}

const reported = new Map<string, number>()
const REPORT_EVERY_MS = 60 * 60 * 1000

/** Places the browser rendered, passed on at most hourly per server. */
export async function reportPlaces(mb: MetaBuilderPort, places: PlaceReport[], now = Date.now()): Promise<number> {
  const fresh = places.filter((p) => now - (reported.get(`${p.name}|${p.url ?? ''}`) ?? 0) > REPORT_EVERY_MS)
  if (fresh.length === 0) return 0
  await mb.call('POST', '/register', { places: fresh })
  for (const p of fresh) reported.set(`${p.name}|${p.url ?? ''}`, now)
  return fresh.length
}

let lastSync = 0
let actionsReported = false

/**
 * Keep the mirror whole and tell MetaBuilder the forms: at most hourly, started from
 * a notes read (no background process to run). A missed push heals here.
 */
export async function syncIfDue(store: NoteStore, mb: MetaBuilderPort, now = Date.now()): Promise<number> {
  if (now - lastSync < REPORT_EVERY_MS) return 0
  lastSync = now
  try {
    if (!actionsReported) {
      await mb.call('POST', '/register', { places: [], actions: INTEL_ACTIONS })
      actionsReported = true
    }
    const since = await store.newestUpdate()
    const answer = await mb.call('GET', `/notes${since ? `?since=${encodeURIComponent(since.toISOString())}` : ''}`)
    let changed = 0
    for (const raw of Array.isArray(answer?.notes) ? answer.notes : []) {
      try {
        if (await store.upsertIfNewer(parseIntelNote(raw))) changed++
      } catch {
        // One malformed note does not stop the rest.
      }
    }
    return changed
  } catch (err) {
    console.warn('[intel] sync with MetaBuilder failed (will retry):', (err as Error).message)
    lastSync = now - REPORT_EVERY_MS + 5 * 60 * 1000
    return 0
  }
}

/** Test hook: forget the module's timers. */
export function resetIntelSyncForTests() {
  lastSync = 0
  actionsReported = false
  reported.clear()
}
