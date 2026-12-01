/**
 * The basic OFFLINE reader: no API key, and it does NOT read the notes. Handwriting can only
 * be read by an AI model, so until a key is set this just names the day from the file name
 * ("water-metro_notes.pdf" → "Water metro notes"). Key facts and the quick check come from
 * the AI later, or from the director typing them. Pure.
 */
import type { DayContent } from './day-content'

/** "03-water-metro_notes.pdf" → "Water metro notes" */
export function titleFromFilename(filename: string): string | null {
  const base = filename.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/^\d+[-_. ]+/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!base) return null
  return base.charAt(0).toUpperCase() + base.slice(1)
}

export function offlineDayContent(filename: string): DayContent {
  return { title: titleFromFilename(filename), titleMl: null, keyFacts: [], questions: [], source: 'offline' }
}
