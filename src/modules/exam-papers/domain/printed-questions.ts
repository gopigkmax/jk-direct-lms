/**
 * Copies multiple-choice questions straight from a PDF's own text — no AI, pure logic. Used for the pages
 * the AI's safety filter refuses (law exams quote offences in plain words). Answers come only from a key
 * printed in the same file; nothing is ever guessed.
 */
import { hasMalayalamScript } from '@/modules/mentorship/domain/bilingual'
import type { ReadPaper } from './paper-reading'

export type PrintedQuestion = ReadPaper['questions'][number] & { number: number }

const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean)
const shape = (l: string) => l.replace(/\d+/g, '#')

/** Page headers and footers: lines at the top or bottom of most pages (page numbers aside). */
function furniture(pages: string[]): Set<string> {
  if (pages.length < 3) return new Set()
  const seen = new Map<string, number>()
  for (const p of pages) {
    const all = lines(p)
    for (const l of new Set([...all.slice(0, 4), ...all.slice(-4)].map(shape))) seen.set(l, (seen.get(l) ?? 0) + 1)
  }
  return new Set([...seen].filter(([, n]) => n > pages.length / 2).map(([l]) => l))
}

const KEY_LINE = /^(\d{1,3})\s*[.):-]\s*\(?([A-D])\)?$/

/** Every "12. B" of every page that is a table of answers, as [question number, 0…3], in printed order. */
function keyEntries(pages: string[]): [number, number][] {
  return pages.flatMap((p) => {
    const found = lines(p).map((l) => KEY_LINE.exec(l)).filter((m) => m !== null)
    return found.length < 5 ? [] : found.map((m): [number, number] => [Number(m[1]), m[2].charCodeAt(0) - 65])
  })
}

/** Question number → 0…3, from any page that is a table of answers. */
export const printedKey = (pages: string[]): Map<number, number> => new Map(keyEntries(pages))

/**
 * The file's answer key as a line for the AI: pages are read in groups, and the key is usually on the last
 * page. Empty when there is none, or when a number has two answers (sections that each start again at 1).
 */
export function printedKeyNote(pages: string[]): string {
  const entries = keyEntries(pages)
  const key = new Map(entries)
  if (key.size === 0 || entries.some(([n, i]) => key.get(n) !== i)) return ''
  const list = [...key].sort((x, y) => x[0] - y[0]).map(([n, i]) => `${n}-${'ABCD'[i]}`)
  return `This file's answer key, by printed question number (it is the answer to use, and counts as printed): ${list.join(' ')}\n\n`
}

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
 * The questions on one page (numbered "12." with choices "A)" … "D)"). `complete` is false when something
 * on the page could not be copied whole, so the page is still reported to the person.
 */
export function printedQuestions(pages: string[], page: number): { questions: PrintedQuestion[]; complete: boolean } {
  const skip = furniture(pages)
  const key = printedKey(pages)
  const questions: PrintedQuestion[] = []
  let complete = true
  let current: { number: number; stem: string[]; options: string[][] } | null = null

  const finish = () => {
    if (!current) return
    const read = matching(current.stem, current.options.map((o) => o.join(' ').trim()))
    const text = join(read.stem)
    // Malayalam (old fonts above all) does not survive copying from a PDF's text; never save a garbled question.
    if (read.options.length === 4 && read.options.every(Boolean) && text && !hasMalayalamScript(text + read.options.join('')) && !GARBLED.test(text + read.options.join(''))) {
      questions.push({ number: current.number, text, options: read.options, correct_index: key.get(current.number) ?? null, explanation: null })
    } else complete = false
    current = null
  }

  const body = lines(pages[page - 1] ?? '').filter((l) => !skip.has(shape(l)))
  // Choices printed side by side can come out on one line.
  for (const line of body.flatMap((l) => l.split(/\s{2,}(?=[B-D]\))/))) {
    if (KEY_LINE.test(line)) continue
    const start = /^(\d{1,3})\s*[.)]\s+(.+)$/.exec(line)
    if (start && (!current || current.options.length === 4)) {
      finish()
      current = { number: Number(start[1]), stem: [start[2]], options: [] }
      continue
    }
    const choice = /^\(?([A-D])\)\s*(.*)$/.exec(line)
    if (!current) {
      // Choices with no question: it began on the page before.
      if (choice) complete = false
      continue
    }
    if (choice && choice[1].charCodeAt(0) - 65 === current.options.length) current.options.push(choice[2] ? [choice[2]] : [])
    else if (current.options.length > 0) current.options[current.options.length - 1].push(line)
    else current.stem.push(line)
  }
  finish()
  // A page of answers holds no questions to miss. A page with no text (a scan) is never taken as read.
  const answersOnly = body.filter((l) => KEY_LINE.test(l)).length >= 5 && !body.some((l) => /^\(?[A-D]\)/.test(l))
  return { questions, complete: complete && (questions.length > 0 || answersOnly) }
}
