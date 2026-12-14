/**
 * Where the notes stop in a notes file — pure, ZERO I/O.
 *
 * Teachers' notes end with practice questions and an answer key. Students study from the notes only;
 * the questions go to the topic's question bank. The answer is a number of pages: 6 = six whole pages,
 * 4.25 = four pages and the top quarter of the fifth.
 */

export interface PageText {
  height: number
  /** Every text line on the page, with its distance from the top. */
  lines: { text: string; y: number }[]
}

/** "6. ", "E. ", "എഫ്. " before a heading. */
const NUMBERING = /^(?:[A-Za-z0-9]{1,3}[.)]|[ഀ-ൿ]{1,4}\.)\s+/

// The Malayalam patterns allow for how PDFs hand the text back: the vowel sign can come before its letter, or
// arrive as an unreadable character (U+FFFD).
const HEADINGS = [
  /^(?:practice|mock|model|sample|previous year(?: psc)?)\s+(?:questions?|test|quiz)\b/i,
  /^answer\s+key\b/i,
  /^(?:പരിശീലന|മാതൃകാ)[\s\uFFFD]*(?:േ?ചാ|ചോ)/,
  /^മുൻവർഷ\s+PSC/,
  /^ഉത്തര\s?സൂചിക/,
]

export function isQuestionsHeading(line: string): boolean {
  const text = line.trim()
  if (text.length > 70) return false
  const bare = text.replace(NUMBERING, '')
  return HEADINGS.some((h) => h.test(bare))
}

/** How many pages of a file are notes. All of them when no practice-question heading is found. */
export function notesEnd(pages: readonly PageText[]): number {
  for (let i = 0; i < pages.length; i++) {
    const { height, lines } = pages[i]
    const heading = lines.filter((l) => isQuestionsHeading(l.text)).sort((a, b) => a.y - b.y)[0]
    if (!heading) continue
    // Nothing above the heading but a section letter or page number: the whole page is questions. Anything
    // more is the last of the notes, so the page is cut at the heading instead.
    const above = lines.filter((l) => l.y < heading.y - 1).reduce((n, l) => n + l.text.trim().length, 0)
    const end = above < 12 ? i : i + Math.max(0, heading.y - 6) / height
    // A file that is nothing but questions is shown as it is, rather than as an empty one.
    return end > 0 ? end : pages.length
  }
  return pages.length
}

/** The pages a reader is shown: the part-page at the cut counts as one. */
export function shownPages(file: { pageCount: number; notesEnd?: number | null }): number {
  return file.notesEnd == null ? file.pageCount : Math.min(file.pageCount, Math.ceil(file.notesEnd))
}

/**
 * How much of page `index` may be shown, from the top (1 = all of it), or null when it may not be shown at
 * all. This is what keeps the answer key from students, whatever page they ask for.
 */
export function shownPart(file: { appUserId: string | null; pageCount: number; notesEnd?: number | null }, index: number): number | null {
  // A student's own upload is theirs to see in full.
  if (file.appUserId !== null) return 1
  // Not looked at yet (the file couldn't be fetched): show nothing rather than risk the answers.
  if (file.notesEnd == null) return null
  if (!Number.isInteger(index) || index < 0 || index >= shownPages(file)) return null
  return Math.min(1, (file.notesEnd ?? file.pageCount) - index)
}

export const hasQuestions = (file: { pageCount: number; notesEnd?: number | null }) => file.notesEnd != null && file.notesEnd < file.pageCount
