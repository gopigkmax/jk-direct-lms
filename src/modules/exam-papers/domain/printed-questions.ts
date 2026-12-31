/**
 * Copies multiple-choice questions straight from a PDF's own text — no AI, pure logic. Used for the pages
 * the AI's safety filter refuses (law exams quote offences in plain words). Answers come only from a key
 * printed in the same file; nothing is ever guessed.
 */
import { hasMalayalamScript } from '@/modules/mentorship/domain/bilingual'
import type { ReadPaper } from './paper-reading'

export type PrintedQuestion = ReadPaper['questions'][number] & { number: number }

const QUESTION = /^(\d{1,3})\s*[.)]\s+(.+)$/
const CHOICE = /^\(?([A-D])\)\s*(.*)$/
/**
 * How a page writes its choices: "A)", else "A." (a name can start that way too), else in small letters. The first
 * style found is the only one: on a page with "A)" choices, "a." is a list inside a question.
 */
const CHOICE_STYLES = [CHOICE, /^([A-D])\.\s+(.*)$/, /^\(?([a-d])\)\s*(.*)$/, /^([a-d])\.\s+(.*)$/]
const choiceOn = (page: string[]) => CHOICE_STYLES.find((style) => page.some((l) => /^b$/i.test(style.exec(l)?.[1] ?? ''))) ?? CHOICE

const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean)
const shape = (l: string) => l.replace(/\d+/g, '#')

/** Page headers and footers: lines at the top or bottom of most pages (page numbers aside). */
function furniture(pages: string[]): Set<string> {
  if (pages.length < 3) return new Set()
  const seen = new Map<string, number>()
  for (const p of pages) {
    const all = lines(p)
    // A choice or a question is never one, however alike they look with their numbers taken out ("A) 17").
    const edge = [...all.slice(0, 4), ...all.slice(-4)].filter((l) => !/^\(?[A-Da-d][.)]|^\d{1,3}\s*[.)]\s+\S/.test(l))
    for (const l of new Set(edge.map(shape))) seen.set(l, (seen.get(l) ?? 0) + 1)
  }
  return new Set([...seen].filter(([, n]) => n > pages.length / 2).map(([l]) => l))
}

/** One or more "12. B" and nothing else on the line. */
const KEY_LINE = /^(?:\d{1,3}\s*[.):-]\s*\(?[A-D]\)?[\s,;|]*)+$/i
const KEY_PAIR = /(\d{1,3})\s*[.):-]\s*\(?([A-D])\)?/gi

/** One page's table of answers: each entry as [question number, 0…3], and which of the lines hold it. */
function keyOn(all: string[]): { entries: [number, number][]; at: Set<number> } {
  const entries: [number, number][] = []
  const at = new Set<number>()
  const entry = (n: string, letter: string) => entries.push([Number(n), letter.toUpperCase().charCodeAt(0) - 65])
  all.forEach((l, i) => {
    if (KEY_LINE.test(l)) {
      for (const m of l.matchAll(KEY_PAIR)) entry(m[1], m[2])
      at.add(i)
      return
    }
    // A table can copy out one cell a line: the number, then its letter.
    const letter = /^\d{1,3}\.?$/.test(l) ? /^(?:\(([A-D])\)|([A-D]))$/i.exec(all[i + 1] ?? '') : null
    if (!letter) return
    entry(l, letter[1] ?? letter[2])
    at.add(i).add(i + 1)
  })
  // A few such lines are something else (a list inside a question).
  return entries.length < 5 ? { entries: [], at: new Set() } : { entries, at }
}

/** Every "12. B" of every page that is a table of answers, in printed order. */
const keyEntries = (pages: string[]) => pages.flatMap((p) => keyOn(lines(p)).entries)

/** Which of a page's lines (as given) are its table of answers, to hide them from the AI. */
export const keyLines = (all: string[]): Set<number> => keyOn(all.map((l) => l.trim())).at

/** A page's text without its table of answers. */
export const withoutKey = (page: string): string => {
  const all = page.split('\n').filter((l) => l.trim())
  const hide = keyLines(all)
  return hide.size === 0 ? page : all.filter((_, i) => !hide.has(i)).join('\n')
}

/**
 * Question number → 0…3, from any page that is a table of answers. Empty when there is none, or when a number has
 * two answers (sections that each start again at 1). The key is matched here and never sent to the AI: its safety
 * filter refuses a request that lists a paper's answers.
 */
export function printedKey(pages: string[]): Map<number, number> {
  const entries = keyEntries(pages)
  const key = new Map(entries)
  return entries.some(([n, i]) => key.get(n) !== i) ? new Map() : key
}

/**
 * The question numbers printed in a file's own text, each with its page (from 1): the run 1, 2, 3… A numbered list
 * inside a question does not disturb it, as only the next number in the run counts. Empty for a scan or a photo.
 */
export function numberedOn(pages: string[]): Map<number, number> {
  const out = new Map<number, number>()
  let next: number | null = null
  pages.forEach((p, i) => {
    for (const l of lines(p)) {
      if (KEY_LINE.test(l)) continue
      const m = /^"?(?:q(?:uestion)?\s*\.?\s*(\d{1,3})\s*[.):-]?|(\d{1,3})\s*[.)])(?:\s|$)/i.exec(l)
      if (!m) continue
      const n = Number(m[1] ?? m[2])
      if (n > 0 && (next === null || n === next)) {
        out.set(n, i + 1)
        next = n + 1
      }
    }
  })
  return out
}

/** About this much text goes into one piece: 25–30 questions. */
const PIECE = 5000

/** A document's text cut into pieces the size of a few pages, each starting where a question starts when one can be told. */
export function textPieces(text: string, most = PIECE): string[] {
  const out: string[] = []
  let piece: string[] = []
  let size = 0
  for (const line of text.split(/\r?\n/)) {
    const starts = /^\s*"?(?:q(?:uestion)?\s*\.?\s*)?\d{1,3}"?(?:\s*[.):,;\t]|\s|$)/i.test(line)
    if (size > 0 && ((size > most && starts) || size > most * 1.5)) {
      out.push(piece.join('\n'))
      piece = []
      size = 0
    }
    piece.push(line)
    size += line.length + 1
  }
  if (piece.join('').trim()) out.push(piece.join('\n'))
  return out
}

/** A page that is a table of answers and nothing else. */
export const answersOnly = (page: string): boolean => keyEntries([page]).length > 0 && !lines(page).some((l) => choiceOn(lines(page)).test(l))

/** Pre-Unicode Malayalam fonts copy out as accented Latin letters; such text is not what the page says. */
const GARBLED = /[\u0080-\u024F\uFFFD]/

/** A new line is kept before a list entry or the closing "Which of …" line; other breaks are the page's wrapping. */
const OWN_LINE = /^(\([ivx]+\)|[a-d]\.|[ivx]+\.|\d\.|Which |Select |Choose )/
const join = (parts: string[]) => parts.reduce((out, l) => (!out ? l : `${out}${OWN_LINE.test(l) ? '\n' : ' '}${l}`), '')

/** "Match the following": the answer table's columns come out one cell a line; put the pairs back. */
function matching(stem: string[], options: string[]): { stem: string[]; options: string[] } {
  const heads = stem.slice(-4)
  const cells = options.map((o) => o.split(/\s+/))
  if (heads.join() !== 'a,b,c,d' || !cells.every((c) => c.length === 4 && c.every((x) => /^([ivx]+|\d)$/.test(x)))) return { stem, options }
  return { stem: stem.slice(0, -4), options: cells.map((c) => c.map((x, i) => `${heads[i]}-${x}`).join(', ')) }
}

/**
 * The questions that begin on one page (numbered "12." with choices "A)" … "D)"); one that runs over is finished from
 * the next page. `complete` is false when something on the page could not be copied whole, so the page is still
 * reported to the person.
 */
export function printedQuestions(pages: string[], page: number): { questions: PrintedQuestion[]; complete: boolean } {
  const skip = furniture(pages)
  const key = printedKey(pages)
  // Choices printed side by side can come out on one line.
  const body = (n: number) =>
    lines(pages[n - 1] ?? '')
      .filter((l) => !skip.has(shape(l)))
      .flatMap((l) => l.split(/\s{2,}(?=\(?[B-Db-d][.)]\s)|\s{2,}(?=\(?[B-D]\))/))

  const read = (n: number) => {
    const choices = choiceOn([...body(n), ...body(n + 1)])
    const questions: PrintedQuestion[] = []
    let complete = true
    /** Choices came before any question: it began on the page before. */
    let leadIn = false
    let current: { number: number; stem: string[]; options: string[][] } | null = null

    const finish = () => {
      if (!current) return
      const q = matching(current.stem, current.options.map((o) => o.join(' ').trim()))
      const text = join(q.stem)
      // Malayalam (old fonts above all) does not survive copying from a PDF's text; never save a garbled question.
      if (q.options.length === 4 && q.options.every(Boolean) && text && !hasMalayalamScript(text + q.options.join('')) && !GARBLED.test(text + q.options.join(''))) {
        questions.push({ number: current.number, text, options: q.options, correct_index: key.get(current.number) ?? null, explanation: null })
      } else complete = false
      current = null
    }
    /** Takes one line; false when it begins the next question. */
    const add = (line: string, now: NonNullable<typeof current>): boolean => {
      const start = QUESTION.exec(line)
      const count = now.options.length
      // The next question begins before this one's choices are done: this one is broken, never run them together.
      if (start && (count === 4 || (count > 0 && Number(start[1]) === now.number + 1))) return false
      const choice = choices.exec(line)
      if (choice && choice[1].toUpperCase().charCodeAt(0) - 65 === count) now.options.push(choice[2] ? [choice[2]] : [])
      else if (count > 0) now.options[count - 1].push(line)
      else now.stem.push(line)
      return true
    }

    for (const line of body(n)) {
      if (KEY_LINE.test(line)) continue
      if (current && add(line, current)) continue
      finish()
      const start = QUESTION.exec(line)
      if (start) current = { number: Number(start[1]), stem: [start[2]], options: [] }
      else if (choices.test(line)) leadIn = true
    }
    const open = current as { number: number; stem: string[]; options: string[][] } | null
    const runsOver = open !== null && open.options.length < 4
    if (open && runsOver) {
      for (const line of body(n + 1)) if (KEY_LINE.test(line) || !add(line, open)) break
    }
    finish()
    return { questions, complete, leadIn, runsOver }
  }

  const own = read(page)
  // Choices at the top belong to the page before, which finished its question with them.
  const complete = own.complete && (!own.leadIn || (page > 1 && read(page - 1).runsOver))
  // A page of answers holds no questions to miss. A page with no text (a scan) is never taken as read.
  return { questions: own.questions, complete: complete && (own.questions.length > 0 || answersOnly(pages[page - 1] ?? '')) }
}
