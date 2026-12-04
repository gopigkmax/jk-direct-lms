/**
 * Fill-in-the-blank quick-check questions — pure logic, ZERO I/O.
 *
 * A question is a sentence from the notes with one gap marked `_____`; the student types what goes in it.
 * Marking is forgiving about what does not matter (case, spaces, punctuation, a leading "the", one slip of
 * the finger in a long English word) and strict about what does (a different name, number or word).
 */
import { MentorshipValidationError } from './programme'

/** How the gap is written in a stored question. */
export const BLANK = '_____'

const BLANK_RUN = /_{3,}/g

/** Lower-case, no punctuation, single spaces, no leading article. Malayalam letters and vowel signs are kept. */
export function normalizeAnswer(raw: string): string {
  return raw
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(the|a|an) /, '')
}

const isLatin = (s: string) => /^[a-z0-9 ]+$/.test(s)

/** Edit distance, stopping early once it passes `max`. */
function distanceWithin(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      best = Math.min(best, cur[j])
    }
    if (best > max) return false
    prev = cur
  }
  return prev[b.length] <= max
}

/** Typos forgiven: none in short or numeric answers, one from 5 letters, two from 10 (English only). */
function typoAllowance(answer: string): number {
  if (!isLatin(answer) || /\d/.test(answer)) return 0
  const letters = answer.replace(/ /g, '').length
  return letters >= 10 ? 2 : letters >= 5 ? 1 : 0
}

/** Is what the student typed right, against the answer and the other accepted spellings? */
export function isBlankRight(given: string | null | undefined, answer: string, accepted: readonly string[] = []): boolean {
  const g = normalizeAnswer(given ?? '')
  if (!g) return false
  for (const raw of [answer, ...accepted]) {
    const a = normalizeAnswer(raw)
    if (!a) continue
    if (g === a || g.replace(/ /g, '') === a.replace(/ /g, '')) return true
    const allow = typoAllowance(a)
    if (allow > 0 && isLatin(g) && distanceWithin(g, a, allow)) return true
  }
  return false
}

/**
 * Ordinary words that carry no fact: verbs, adjectives and small words any sentence has. A PSC quick check tests
 * the fact (who, when, how many, where, what it is called), so a gap over one of these is a grammar exercise, not
 * a study question ("…where each is _____" → "awarded").
 */
const ORDINARY_WORDS = new Set(
  `a an the and or but nor of in on at by for with from to into onto upon about as than then so also only even very
  is are was were be been being am has have had do does did will would shall should can could may might must
  it its this that these those there here which who whom whose what when where why how each every all any some
  many much more most few several both other another such same own one
  awarded award given give gives started start starts begun began begin founded established set up known called
  named located situated held hold made make makes built born died written write published introduced launched
  formed created received receive won win used use celebrated observed declared passed signed elected appointed
  became become becomes considered regarded based kept took taken gave got get seen see
  important famous popular major main great big small large new old good best various different
  related associated connected present presented organised organized conducted performed`
    .split(/\s+/)
    .filter(Boolean),
)

/**
 * True when an AI-drafted gap holds an ordinary word instead of a fact: every word of the answer is an ordinary
 * word and it has no digit. Names, years, numbers, places and subject terms all pass.
 */
export function isOrdinaryAnswer(answer: string): boolean {
  const n = normalizeAnswer(answer)
  if (!n || /\d/.test(n)) return false
  return n.split(' ').every((w) => ORDINARY_WORDS.has(w))
}

/** The sentence split around its gap, for showing an input box in the middle. */
export function splitAtBlank(text: string): { before: string; after: string } {
  const at = text.indexOf(BLANK)
  if (at < 0) return { before: text, after: '' }
  return { before: text.slice(0, at), after: text.slice(at + BLANK.length) }
}

export interface BlankQuestionInput {
  text?: string | null
  answer?: string | null
  acceptedAnswers?: (string | null | undefined)[] | string | null
  explanation?: string | null
}

export interface BlankQuestion {
  text: string
  answer: string
  acceptedAnswers: string[]
  explanation: string | null
}

/**
 * A blank question as the director or the AI wrote it → the stored shape. The sentence must have exactly one
 * gap, and the answer must not be sitting in the sentence already.
 */
export function normalizeBlankQuestion(input: BlankQuestionInput): BlankQuestion {
  const text = (input.text ?? '').replace(/\s+/g, ' ').trim().replace(BLANK_RUN, BLANK)
  if (!text) throw new MentorshipValidationError('the sentence is required')
  if (text.length > 400) throw new MentorshipValidationError('the sentence must be 400 characters or fewer')
  const gaps = text.split(BLANK).length - 1
  if (gaps !== 1) throw new MentorshipValidationError('mark exactly one gap in the sentence with _____')
  const answer = (input.answer ?? '').replace(/\s+/g, ' ').trim()
  if (!answer) throw new MentorshipValidationError('the answer is required')
  if (answer.length > 80) throw new MentorshipValidationError('the answer must be 80 characters or fewer')
  const na = normalizeAnswer(answer)
  if (!na) throw new MentorshipValidationError('the answer needs letters or numbers')
  const rest = normalizeAnswer(text.replace(BLANK, ' '))
  if (` ${rest} `.includes(` ${na} `)) throw new MentorshipValidationError('the answer is already in the sentence')
  const rawAccepted = Array.isArray(input.acceptedAnswers) ? input.acceptedAnswers : (input.acceptedAnswers ?? '').split(/[\n,;]/)
  const seen = new Set([na])
  const acceptedAnswers: string[] = []
  for (const a of rawAccepted) {
    const t = (a ?? '').replace(/\s+/g, ' ').trim().slice(0, 80)
    const n = normalizeAnswer(t)
    if (!n || seen.has(n)) continue
    seen.add(n)
    acceptedAnswers.push(t)
    if (acceptedAnswers.length === 5) break
  }
  const explanation = (input.explanation ?? '').replace(/\s+/g, ' ').trim().slice(0, 300) || null
  return { text, answer, acceptedAnswers, explanation }
}

/**
 * A question opened for editing: its sentence as words, with the words the gap hides (`start`..`end`,
 * inclusive; -1 when no gap is picked yet). The director taps a word to hide it and moves or widens the gap
 * word by word; `wordsToBlank` turns it back into the stored sentence + answer.
 */
export interface BlankWords {
  words: string[]
  start: number
  end: number
}

const EDGE_PUNCT = /^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu
const hasCore = (word: string) => /[\p{L}\p{N}]/u.test(word)
const lead = (word: string) => /^[^\p{L}\p{M}\p{N}]*/u.exec(word)![0]
const trail = (word: string) => /[^\p{L}\p{M}\p{N}]*$/u.exec(word)![0]

/** Can this word be (part of) a gap? A lone dash or bracket cannot. */
export const canHideWord = hasCore

/** A stored question → its full sentence as words, with the answer's words marked as the gap. */
export function blankToWords(text: string, answer: string): BlankWords {
  const at = text.indexOf(BLANK)
  const full = at < 0 ? text : text.slice(0, at) + answer + text.slice(at + BLANK.length)
  const words: string[] = []
  let start = -1
  let end = -1
  for (const m of full.matchAll(/\S+/g)) {
    const i = words.length
    words.push(m[0])
    if (at < 0 || !hasCore(m[0])) continue
    // The word's letters (without punctuation around them) overlap the answer's place in the sentence.
    const from = m.index! + lead(m[0]).length
    const to = m.index! + m[0].length - trail(m[0]).length
    if (from < at + answer.length && to > at) {
      if (start < 0) start = i
      end = i
    }
  }
  return { words, start, end }
}

/** The words with their gap → the stored sentence (one `_____`) and answer. Punctuation stays in the sentence. */
export function wordsToBlank({ words, start, end }: BlankWords): { text: string; answer: string } {
  if (start < 0 || end < start || end >= words.length) return { text: words.join(' '), answer: '' }
  const hidden = words.slice(start, end + 1)
  const answer = hidden.join(' ').replace(EDGE_PUNCT, '')
  const gap = lead(hidden[0]) + BLANK + trail(hidden[hidden.length - 1])
  return { text: [...words.slice(0, start), gap, ...words.slice(end + 1)].join(' '), answer }
}

/** Move the gap one word left (-1) or right (+1), keeping its width; skips nothing, stops at the ends. */
export function moveBlank(b: BlankWords, by: -1 | 1): BlankWords {
  if (b.start < 0) return b
  const start = b.start + by
  const end = b.end + by
  if (start < 0 || end >= b.words.length || !hasCore(b.words[start]) || !hasCore(b.words[end])) return b
  return { ...b, start, end }
}

/** Widen (+1) or narrow (-1) the gap by one word on its right side; it always keeps at least one word. */
export function resizeBlank(b: BlankWords, by: -1 | 1): BlankWords {
  if (b.start < 0) return b
  const end = b.end + by
  if (end < b.start || end >= b.words.length || !hasCore(b.words[end])) return b
  return { ...b, end }
}
