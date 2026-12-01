import type { IntelNoteRow } from '../domain/intel-notes'

/** The app's mirror of the notes (infrastructure: Prisma). */
export interface NoteStore {
  /** Store it if it is newer than what is held. Returns whether it was stored. */
  upsertIfNewer(note: IntelNoteRow): Promise<boolean>
  /** Take the buzz for this copy, only if it IS the stored version and not buzzed yet. */
  claimNotify(note: IntelNoteRow, key: string): Promise<boolean>
  get(id: number): Promise<StoredNote | null>
  /** Theirs or shared, not removed, newest first; optionally one place (and record). */
  listFor(email: string, filter: { place?: string; recordId?: string | null }): Promise<StoredNote[]>
  markRead(id: number, email: string, version: number): Promise<void>
  newestUpdate(): Promise<Date | null>
}

export interface StoredNote {
  id: number
  version: number
  ownerEmail: string | null
  visibility: string
  placeResource: string | null
  state: string
  data: Record<string, unknown>
  /** The version this person last opened, if any. */
  readVersion: number | null
}

/** What MetaBuilder answers: a note, a list of notes, or the asks made on a place. */
export interface MetaBuilderAnswer {
  note?: unknown
  notes?: unknown
  asks?: unknown
  [key: string]: unknown
}

/** Signed calls to MetaBuilder as the app (infrastructure: fetch). */
export interface MetaBuilderPort {
  call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<MetaBuilderAnswer | null>
}

/** Sends one push to a person's devices (the push module). */
export type Buzz = (email: string, push: { title: string; body: string; url: string; tag: string }) => Promise<number>
