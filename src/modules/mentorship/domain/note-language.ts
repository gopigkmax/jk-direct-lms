/**
 * The two languages a day's notes come in — pure logic, ZERO I/O. The director uploads an English and a
 * Malayalam set; the reader shows one at a time.
 */
export const NOTE_LANGUAGES = ['en', 'ml'] as const
export type NoteLanguage = (typeof NOTE_LANGUAGES)[number]

export const NOTE_LANGUAGE_NAME: Record<NoteLanguage, string> = { en: 'English', ml: 'Malayalam' }

/** Anything unrecognised is English (what every file uploaded before the two sets is filed as). */
export const noteLanguage = (value: unknown): NoteLanguage => (value === 'ml' ? 'ml' : 'en')

/** The languages present in these files, English first. */
export function languagesOf(files: { language?: string | null }[]): NoteLanguage[] {
  const have = new Set(files.map((f) => noteLanguage(f.language)))
  return NOTE_LANGUAGES.filter((l) => have.has(l))
}

/** The files of one language; all of them if there are none in it, so the reader is never blank. */
export function filesIn<T extends { language?: string | null }>(files: T[], language: NoteLanguage): T[] {
  const mine = files.filter((f) => noteLanguage(f.language) === language)
  return mine.length > 0 ? mine : files
}
