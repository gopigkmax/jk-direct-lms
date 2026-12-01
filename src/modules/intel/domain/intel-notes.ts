import { createHmac } from 'node:crypto'

/**
 * MetaBuilder Intelligence notes — the pure rules. No I/O. (Ported from Retention Hub;
 * here a place's "resource" is the permission key that sees its page, e.g. "record:view".)
 *
 * Notes are written by the MetaBuilder team agent and stuck to a *place* this app
 * declares in its own code (a page, or one record's drawer). MetaBuilder owns them and
 * pushes every change here ("intel.note"); this app mirrors them, decides who may see
 * each one with its own permissions, and calls MetaBuilder back, signed, as the person.
 * Contract: MetaBuilder docs/design/intel-notes.md.
 */

export class IntelNoteValidationError extends Error {
  override name = 'IntelNoteValidationError'
}

export interface IntelNoteRow {
  id: number
  version: number
  sourceUpdated: Date
  ownerEmail: string | null
  visibility: 'owner' | 'app'
  place: string
  placeResource: string | null
  recordId: string | null
  state: string
  notifyEmail: string | null
  /** The note as MetaBuilder sent it (minus notify_email, which is per delivery). */
  data: Record<string, unknown>
}

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const opt = (v: unknown, max: number): string | null => str(v, max) || null

/** A pushed note, checked. Throws on anything that would put a bad row in the mirror. */
export function parseIntelNote(json: unknown): IntelNoteRow {
  if (typeof json !== 'object' || json === null) throw new IntelNoteValidationError('note: an object')
  const n = json as Record<string, unknown>
  const id = Number(n.id)
  const version = Number(n.version)
  if (!Number.isInteger(id) || id <= 0) throw new IntelNoteValidationError('note.id: a positive integer')
  if (!Number.isInteger(version) || version < 0) throw new IntelNoteValidationError('note.version: an integer')
  const updated = new Date(str(n.updated_at, 40))
  if (Number.isNaN(updated.getTime())) throw new IntelNoteValidationError('note.updated_at: an ISO time')
  const visibility = n.visibility === 'app' ? 'app' : 'owner'
  const place = str(n.place, 48)
  if (!place) throw new IntelNoteValidationError('note.place is required')
  const data = { ...n }
  delete data.notify_email
  return {
    id,
    version,
    sourceUpdated: updated,
    ownerEmail: opt(n.owner_email, 320)?.toLowerCase() ?? null,
    visibility,
    place,
    placeResource: opt(n.place_resource, 64),
    recordId: opt(n.record_id, 200),
    state: str(n.state, 16) || 'live',
    notifyEmail: opt(n.notify_email, 320)?.toLowerCase() ?? null,
    data,
  }
}

/** Keep the newest copy: higher version, or the same version changed later. */
export function isNewer(
  existing: { version: number; sourceUpdated: Date } | null,
  incoming: { version: number; sourceUpdated: Date },
): boolean {
  if (!existing) return true
  if (incoming.version !== existing.version) return incoming.version > existing.version
  return incoming.sourceUpdated.getTime() > existing.sourceUpdated.getTime()
}

export interface Viewer {
  email: string
  /** Does this person hold the permission key (e.g. "record:view")? */
  can: (permission: string) => boolean
}

/**
 * Who sees a note: the person it belongs to, or everyone if it is shared — and in
 * both cases only someone who can see the page it is on. A removed note is no one's.
 */
export function canSeeNote(
  note: { ownerEmail: string | null; visibility: string; placeResource: string | null; state: string },
  viewer: Viewer,
): boolean {
  if (note.state === 'removed') return false
  const mine = note.ownerEmail !== null && note.ownerEmail === viewer.email.trim().toLowerCase()
  if (!mine && note.visibility !== 'app') return false
  return note.placeResource ? viewer.can(note.placeResource) : true
}

/**
 * Buzz the person this delivery names, once per (version, state). MetaBuilder retries
 * a delivery whose answer it did not get; a second copy must not buzz again.
 */
export function notifyKey(note: { version: number; state: string; notifyEmail: string | null }): string | null {
  if (!note.notifyEmail || (note.state !== 'live' && note.state !== 'failed')) return null
  return `${note.version}:${note.state}:${note.notifyEmail}`
}

/** The push a ready note sends: "New note on Influencers", opening it. */
export function notePush(note: IntelNoteRow): { title: string; body: string; url: string; tag: string } {
  const d = note.data
  const where = str(d.record_label, 80) || str(d.place_label, 80) || 'MetaBuilder Intelligence'
  const failed = note.state === 'failed' || Boolean(d.failure)
  return {
    title: failed ? `A note on ${where} couldn't be made` : `New note on ${where}`,
    body: str(d.title, 160) || 'Open it to see what the agent found.',
    url: noteLink(note),
    tag: `intel-${note.id}`,
  }
}

/** Where a note opens: its place's page with the note asked for, else the feed. */
export function noteLink(note: { id: number; data: Record<string, unknown> }): string {
  const place = str(note.data.place_url, 1000)
  let base = place.startsWith('/') && !place.startsWith('//') ? place : '/intelligence'
  if (base.includes('{id}')) {
    // A record's place: its address pattern, with this note's record.
    const record = str(note.data.record_id, 200)
    base = record ? base.split('{id}').join(encodeURIComponent(record)) : '/intelligence'
  }
  const url = new URL(base, 'http://app.local')
  url.searchParams.set('mb_note', String(note.id))
  return `${url.pathname}${url.search}`
}

/** MetaBuilder's signature on the app's calls: HMAC(secret, ts + "." + path?query + "." + body). */
export function signForMetaBuilder(secret: string, timestamp: string, pathAndQuery: string, body: string): string {
  const mac = createHmac('sha256', secret)
    .update(`${timestamp}.`)
    .update(pathAndQuery, 'utf8')
    .update('.')
    .update(body, 'utf8')
  return `sha256=${mac.digest('hex')}`
}

const PLACE_NAME = /^[a-z][a-z0-9_]{0,47}$/

export interface PlaceReport {
  name: string
  label: string
  has_id: boolean
  resource: string | null
  url: string | null
}

/** What the browser says it rendered, cleaned before it is passed on. */
export function parsePlaceReports(json: unknown): PlaceReport[] {
  const list = (json as { places?: unknown } | null)?.places
  if (!Array.isArray(list)) throw new IntelNoteValidationError('places: a list')
  const out: PlaceReport[] = []
  for (const item of list.slice(0, 50)) {
    if (typeof item !== 'object' || item === null) continue
    const p = item as Record<string, unknown>
    const name = str(p.name, 48)
    if (!PLACE_NAME.test(name) || name === 'feed') continue
    const url = str(p.url, 1000).replace(/%7Bid%7D/gi, '{id}')
    out.push({
      name,
      label: str(p.label, 120) || name,
      has_id: Boolean(p.has_id),
      resource: opt(p.resource, 64),
      url: url.startsWith('/') && !url.startsWith('//') ? url : null,
    })
  }
  return out
}
