/**
 * A paper is read in groups of pages, and each group also sees the page after it, so a question cut by the
 * edge is read whole. These put the groups' questions back together and find the ones nobody copied.
 * Pure logic, no I/O.
 */
import type { ReadPaper } from './paper-reading'

type Read = ReadPaper['questions'][number]

const words = (t: string) => new Set(t.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])

/** All four choices are there. */
export const isWhole = (q: Pick<Read, 'text' | 'options'>): boolean => !!q.text.trim() && q.options.filter((o) => o.trim()).length === 4

/** The same printed question read twice (the two copies are rarely letter for letter the same). */
function sameQuestion(a: Read, b: Read): boolean {
  if (a.number === null || a.number !== b.number) return false
  if (!isWhole(a) || !isWhole(b)) return true
  const alike = (s: string, t: string) => {
    const [x, y] = [words(s), words(t)]
    return [...x].filter((w) => y.has(w)).length >= 0.7 * Math.max(x.size, y.size)
  }
  return alike(a.text, b.text) && a.options.filter((o, i) => alike(o, b.options[i])).length >= 2
}

/**
 * The groups' questions in page order. A question both neighbours read is kept once, the whole copy first.
 * Only neighbours are compared: a paper's sections may each start again at 1.
 */
export function joinPageGroups<Q extends Read>(groups: Q[][]): Q[][] {
  const out = groups.map((g) => [...g])
  for (let g = 1; g < out.length; g++) {
    out[g] = out[g].filter((q) => {
      const i = out[g - 1].findIndex((p) => sameQuestion(p, q))
      if (i < 0) return true
      if (!isWhole(out[g - 1][i]) && isWhole(q)) out[g - 1][i] = q
      return false
    })
  }
  return out
}

/**
 * Printed numbers that were not read, or not read whole. Told from the numbering itself and the answer key;
 * empty when the paper has no single run of numbers (then a gap says nothing).
 */
export function missingNumbers(questions: Read[], keyNumbers: number[] = [], /** The numbers seen in the file's own text. */ printed: number[] = []): number[] {
  const numbers = questions.map((q) => q.number).filter((n): n is number => n !== null && n > 0)
  if (numbers.length < 3 || numbers.length < questions.length * 0.8 || new Set(numbers).size !== numbers.length) return []
  const lowest = Math.min(...numbers)
  const first = lowest <= 5 ? 1 : lowest
  const last = Math.max(...numbers)
  // A stray number (a year read as a question number) would make up hundreds of gaps.
  if (last - first + 1 > numbers.length * 1.5 + 5) return []
  const whole = new Set(questions.filter(isWhole).map((q) => q.number))
  // The file's own text also tells what comes after the last question read; ignored when it does not match what was read.
  const seen = new Set(printed)
  const alike = numbers.filter((n) => seen.has(n)).length >= numbers.length * 0.8
  const expected = new Set([...Array.from({ length: last - first + 1 }, (_, i) => first + i), ...keyNumbers, ...(alike ? printed : [])])
  return [...expected].filter((n) => !whole.has(n)).sort((a, b) => a - b)
}

/** The group a missing question is on: where the question before it was read (its next page is shown too). */
export function groupOf(groups: Read[][], number: number): number {
  let best = 0
  let nearest = 0
  groups.forEach((g, i) => {
    for (const q of g) if (q.number !== null && q.number < number && q.number > nearest) [best, nearest] = [i, q.number]
  })
  return best
}

/** Puts re-read questions in: over the broken copy, else after the question printed before them. */
export function insertFound<Q extends Read>(questions: Q[], found: Q[], wanted: number[]): Q[] {
  const out = [...questions]
  for (const q of [...found].sort((a, b) => (a.number ?? 0) - (b.number ?? 0))) {
    if (q.number === null || !wanted.includes(q.number) || !isWhole(q)) continue
    const at = out.findIndex((x) => x.number === q.number)
    if (at >= 0) {
      if (!isWhole(out[at])) out[at] = q
      continue
    }
    const n = q.number
    const after = out.reduce((last, x, i) => (x.number !== null && x.number < n ? i : last), -1)
    out.splice(after + 1, 0, q)
  }
  return out
}
