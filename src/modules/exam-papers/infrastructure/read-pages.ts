import { LlmIncompleteError } from '@/modules/ai/application/ports'
import type { LlmFile } from '@/modules/ai/domain/files'
import { isRateLimited, readInPieces, waitOutRateLimit } from '@/modules/ai/domain/pieces'
import { QuestionPaperValidationError } from '../application/question-paper'
import { groupOf, insertFound, joinPageGroups, missingNumbers } from '../domain/page-groups'
import type { ReadPaper } from '../domain/paper-reading'
import { answersOnly, numberedOn, printedKey, printedQuestions, textPieces, withoutKey, type PrintedQuestion } from '../domain/printed-questions'

/** Pages per AI call: a whole 24-page paper in one call came back with only its last 20 questions. */
const PAGES_PER_CALL = 4
const CALLS_AT_ONCE = 3
/** A refused piece of text is not cut smaller than this: two or three questions. */
const SMALLEST_PIECE = 400

/** A page image, or a piece of the text taken out of a Word / Excel / CSV file. */
export type Page = LlmFile | string

type Read = ReadPaper['questions'][number]

export interface PagesRead<R extends { questions: Read[] }> {
  /** Every question once, in the paper's order. */
  questions: R['questions']
  /** The answers as they came, in page order, for whatever else they carry (a title, the cover). */
  parts: R[]
  /** Printed numbers that were seen to be missing and could not be found. */
  notRead: number[]
  /** Pages that could not be read, or only partly. */
  unread: number[]
}

/**
 * Every question of a paper, read in small groups of pages. What keeps questions from being lost:
 *   - each group also sees the page after it, so a question cut by the edge is read whole;
 *   - the printed numbers show what was passed over, and those are looked for once more;
 *   - a page the AI refuses is copied from the file's own text, and what still fails is named;
 *   - answers come from the file's own key by number, matched here: the AI's filter refuses a list of answers;
 *   - when the AI service is busy it waits, instead of giving the paper up.
 */
export async function readAllPages<R extends { questions: Read[] }>(all: Page[], /** Each page's own text ([] for photos and scans). */ texts: string[], call: (user: string, files: LlmFile[]) => Promise<R>, copied: (questions: PrintedQuestion[]) => R): Promise<PagesRead<R>> {
  const noun = typeof all[0] === 'string' ? 'part' : 'page'
  const ask = (user: string, some: Page[]) => {
    const files = some.filter((p) => typeof p !== 'string')
    const pieces = some.filter((p) => typeof p === 'string').map((t, i) => `=== Part ${i + 1} ===\n${t}`)
    const intro = pieces.length ? 'The paper is given below as text taken out of a document or spreadsheet, so a question and its options may be split across cells or lines. ' : ''
    return waitOutRateLimit(() => call([intro + user, ...pieces].join('\n\n'), files)).catch((err: unknown) => {
      throw isRateLimited(err) ? new QuestionPaperValidationError('the AI is busy right now. Nothing was added; try again in a few minutes') : err
    })
  }
  const key = printedKey(texts)
  // The answer pages at the end hold nothing more to copy. With no key in the text, a group is shown the last page.
  let end = all.length
  while (key.size > 0 && end > 1 && answersOnly(texts[end - 1] ?? '')) end--
  // The key itself is never shown to the AI (page images come with it painted over).
  const pages = all.slice(0, end).map((p) => (typeof p === 'string' && key.size > 0 ? withoutKey(p) : p))

  /** Pages of the paper, then up to two more: the page after them, and the final page when the key may be on it. */
  const askPages = (some: Page[], only?: number[]) => {
    const after = pages.indexOf(some[some.length - 1]) + 1
    const extra: Page[] = after < pages.length ? [pages[after]] : []
    const notes = [only ? `Copy ONLY the questions printed with these numbers, wherever they are on the attached ${noun}s: ${only.join(', ')}. They were missed before, so look carefully.` : `Copy the questions from the attached ${noun}s of the paper.`]
    if (extra.length && !only) notes.push(`Attached ${noun} ${some.length + 1} is the ${noun} after these: use it ONLY to finish a question that begins on an earlier attached ${noun} and runs over. Do not copy a question that begins on it.`)
    if (key.size === 0 && after < pages.length - 1) {
      extra.push(pages[pages.length - 1])
      notes.push(`The LAST attached ${noun} is the paper's final ${noun}, there only in case it holds the answer key: use its answers, but do not copy any question from it.`)
    } else if (key.size === 0 && extra.length) notes.push(`If that ${noun} holds the answer key, use its answers.`)
    if (!only && some[0] !== pages[0]) notes.push(`If the first ${noun} starts in the middle of a question (its number is on a ${noun} you were not given), leave that question out.`)
    return ask(notes.join(' '), [...some, ...extra])
  }
  const alone = (page: Page) => ask(`Copy the questions from the attached ${noun} of the paper.`, [page])
  /** A piece of text that is refused is read in ever smaller pieces, so one question's wording does not cost the others. */
  const readText = async (text: string): Promise<R> => {
    try {
      return await alone(text)
    } catch (err) {
      const smaller = text.length > SMALLEST_PIECE ? textPieces(text, text.length / 2) : []
      if (!(err instanceof LlmIncompleteError) || smaller.length < 2) throw err
      const done = await Promise.all(smaller.map((t) => readText(t).catch((e: unknown) => { if (e instanceof LlmIncompleteError) return null; throw e })))
      const kept = done.filter((d) => d !== null)
      if (kept.length === 0) throw err
      return { ...kept[0], questions: kept.flatMap((d) => d.questions) }
    }
  }
  const readPages = (some: Page[]) =>
    askPages(some).catch((err) => {
      // Down to one page, the blame may lie with the pages shown beside it: read it alone before giving up.
      if (some.length > 1 || !(err instanceof LlmIncompleteError)) throw err
      if (typeof some[0] === 'string') return readText(some[0])
      if (pages.length === 1) throw err
      return alone(some[0])
    })
  const stoppedEarly = (err: unknown) => {
    if (!(err instanceof LlmIncompleteError)) return false
    console.error('[exam-papers] reading stopped early, trying fewer pages:', err.message)
    return true
  }
  // A page copied only partly from its text is kept, and still named.
  const unread: number[] = []
  const fromText = (page: number) => {
    const own = printedQuestions(texts, page)
    if (own.questions.length === 0) return own.complete ? copied([]) : null
    if (!own.complete) unread.push(page)
    return copied(own.questions)
  }

  // A piece of text holds as many questions as several pages: one a call, side by side.
  const perCall = typeof all[0] === 'string' ? 1 : PAGES_PER_CALL
  const groups: Page[][] = []
  for (let i = 0; i < pages.length; i += perCall) groups.push(pages.slice(i, i + perCall))
  const read: R['questions'][] = []
  const parts: R[] = []
  for (let i = 0; i < groups.length; i += CALLS_AT_ONCE) {
    const done = await Promise.all(groups.slice(i, i + CALLS_AT_ONCE).map((some, j) => readInPieces(some, readPages, stoppedEarly, (i + j) * perCall + 1, fromText)))
    for (const d of done) {
      // A group read in smaller pieces overlaps inside itself too.
      read.push(joinPageGroups(d.parts.map((p) => p.questions)).flat())
      parts.push(...d.parts)
      unread.push(...d.unread)
    }
  }

  const joined = joinPageGroups(read)
  let questions: R['questions'] = joined.flat()
  // The numbering shows what was passed over: look for those once more, on the pages where they must be.
  const printed = numberedOn(texts.slice(0, end))
  const missing = missingNumbers(questions, [...key.keys()], [...printed.keys()])
  if (missing.length > 0) {
    const byGroup = new Map<number, number[]>()
    for (const n of missing) {
      const page = printed.get(n)
      const g = page === undefined ? groupOf(joined, n) : Math.floor((page - 1) / perCall)
      byGroup.set(g, [...(byGroup.get(g) ?? []), n])
    }
    const again = [...byGroup]
    for (let i = 0; i < again.length; i += CALLS_AT_ONCE) {
      const found = await Promise.all(
        again.slice(i, i + CALLS_AT_ONCE).map(([g, numbers]) =>
          askPages(groups[g], numbers).catch((err) => {
            // The rest of the paper is good: say these were not read rather than lose it all.
            console.error('[exam-papers] could not re-read questions', numbers.join(', '), err)
            return null
          }),
        ),
      )
      questions = insertFound(questions, found.flatMap((f) => f?.questions ?? []), missing)
    }
  }
  const there = new Set(questions.map((q) => q.number))
  // Numbers that repeat (sections each starting at 1) do not say which question an answer is for.
  const numbers = questions.flatMap((q) => (q.number === null ? [] : [q.number]))
  if (new Set(numbers).size === numbers.length) questions = questions.map((q) => (q.number !== null && key.has(q.number) ? { ...q, correct_index: key.get(q.number)!, ...('answer_printed' in q ? { answer_printed: true } : {}) } : q))
  return { questions, parts, notRead: missing.filter((n) => !there.has(n)), unread: [...new Set(unread)].sort((a, b) => a - b) }
}
