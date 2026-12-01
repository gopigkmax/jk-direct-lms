/**
 * MetaBuilder Intelligence (browser side) — notes from the MetaBuilder team agent, stuck
 * to places this app renders (`<AgentNotes place=… />`). The server mirrors them and
 * decides who sees what; everything here goes through /api/intelligence.
 */

/** A refusal or failure from the app's own API, with the message to show. */
export class IntelApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
    this.name = 'IntelApiError'
  }
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers }, cache: 'no-store' })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new IntelApiError(body.error ?? 'That did not work. Try again in a moment.', res.status)
  }
  return res.json() as Promise<T>
}

/** Every note list on the page listens, so a change anywhere refreshes them all. */
export const NOTES_CHANGED = 'mb-intel-changed'
export function notesChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(NOTES_CHANGED))
}

export interface IntelEvidence {
  label: string
  url: string
}

export interface IntelAction {
  name: string
  label: string
  payload: Record<string, string | number>
}

/** A note as MetaBuilder wrote it (docs/design/intel-notes.md in MetaBuilder). */
export interface IntelNote {
  id: number
  version: number
  origin: 'chat' | 'ask' | 'routine' | 'agent' | string
  owner_email: string | null
  asked_by: string
  asked_text: string
  ask_label: string
  visibility: 'owner' | 'app'
  place: string
  place_label: string
  place_resource: string | null
  place_url: string | null
  record_id: string | null
  record_label: string | null
  title: string
  body: string
  caveat: string
  evidence: IntelEvidence[]
  as_of: string | null
  period_from: string | null
  period_to: string | null
  repeat: { label: string; paused?: boolean } | null
  state: 'live' | 'refreshing' | 'failed' | 'removed' | string
  change_note: string
  failure: { reason: string; retry_at: string | null } | null
  action: IntelAction | null
  accepted_at: string | null
  request: { ticket_id: number } | null
  created_at: string
  updated_at: string
}

export interface NoteView {
  id: number
  version: number
  unread: boolean
  mine: boolean
  note: IntelNote
}

export type Reaction = 'useful' | 'not_useful' | 'wrong' | 'too_often'

export interface PlaceInfo {
  name: string
  label: string
  has_id: boolean
  resource: string | null
  url: string | null
}

const qs = (p: Record<string, string | undefined>) => {
  const s = new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined) as [string, string][]).toString()
  return s ? `?${s}` : ''
}

export const intelApi = {
  notes: (place?: string, record?: string) =>
    fetchJson<{ notes: NoteView[] }>(`/intelligence/notes${qs({ place, record })}`).then((r) => r.notes),
  unread: () => fetchJson<{ unread: number }>('/intelligence/unread').then((r) => r.unread),
  read: (id: number) => fetchJson<{ ok: boolean }>(`/intelligence/notes/${id}/read`, { method: 'POST', body: '{}' }),
  change: (id: number, op: 'react' | 'refresh' | 'repeat' | 'visibility' | 'accept' | 'remove', body: Record<string, unknown> = {}) =>
    fetchJson<{ note: NoteView }>(`/intelligence/notes/${id}/${op}`, { method: 'POST', body: JSON.stringify(body) }).then((r) => r.note),
  ask: (body: { place: string; record_id?: string | null; record_label?: string | null; text: string }) =>
    fetchJson<{ note: NoteView }>('/intelligence/asks', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.note),
  asks: (place: string) =>
    fetchJson<{ asks: { text: string; done_for: string[]; times: number }[] }>(`/intelligence/asks${qs({ place })}`).then((r) => r.asks),
  places: (places: PlaceInfo[]) =>
    fetchJson<{ reported: number }>('/intelligence/places', { method: 'POST', body: JSON.stringify({ places }) }),
}

const reported = new Set<string>()

/** Tell the server (once per page load per place) that this place exists in the app. */
export function reportPlace(place: PlaceInfo) {
  const key = `${place.name}|${place.url ?? ''}`
  if (reported.has(key)) return
  reported.add(key)
  intelApi.places([place]).catch(() => reported.delete(key))
}

/** A note's place, opened on its own record when it has one; the feed otherwise. */
export function placeLink(note: Pick<IntelNote, 'id' | 'place_url' | 'record_id'>): string {
  const raw = note.place_url && note.place_url.startsWith('/') && !note.place_url.startsWith('//') ? note.place_url : '/intelligence'
  const filled = raw.includes('{id}') ? (note.record_id ? raw.split('{id}').join(encodeURIComponent(note.record_id)) : '/intelligence') : raw
  const url = new URL(filled, 'http://app.local')
  url.searchParams.set('mb_note', String(note.id))
  return `${url.pathname}${url.search}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "9 Oct – 7 Nov" (dates are the data's, as the agent stated them). */
export function periodText(from: string | null, to: string | null): string {
  const d = (s: string) => {
    const [, m, day] = s.split('-').map(Number)
    return `${day} ${MONTHS[(m || 1) - 1]}`
  }
  if (from && to) return from === to ? d(from) : `${d(from)} – ${d(to)}`
  return from ? `from ${d(from)}` : to ? `to ${d(to)}` : ''
}

/** "Mon 3 Nov 06:12", in the reader's own time. */
export function asOfText(iso: string | null): string {
  if (!iso) return ''
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return ''
  return t.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/** A note as plain text with its links, for pasting into WhatsApp or an email. */
export function noteAsText(note: IntelNote, origin = typeof window === 'undefined' ? '' : window.location.origin): string {
  const lines = [...(note.asked_text && note.title ? [`Question: ${note.asked_text}`, ''] : []), note.title, '', note.body]
  if (note.caveat) lines.push('', note.caveat)
  const period = periodText(note.period_from, note.period_to)
  if (period || note.as_of) lines.push('', [period && `About ${period}`, note.as_of && `as of ${asOfText(note.as_of)}`].filter(Boolean).join(' · '))
  if (note.evidence.length) lines.push('', ...note.evidence.map((e) => `• ${e.label}: ${origin}${e.url}`))
  return lines.join('\n')
}
