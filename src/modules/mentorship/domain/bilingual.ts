/**
 * Questions in two languages — pure logic, ZERO I/O. English is what is stored and graded; Malayalam sits
 * beside it with the options in the SAME order, so switching language never changes which answer is right.
 * Students see the Malayalam only after staff approve it, and only while the English it was approved
 * against has not changed.
 */

export interface MlFields {
  textMl?: string | null
  optionsMl?: string[] | null
  explanationMl?: string | null
  /** Fingerprint of the English at the moment staff approved the Malayalam. */
  mlApprovedFor?: string | null
  /** What the translation check wants a person to look at; null = nothing. */
  mlNote?: string | null
}

export interface EnglishQuestion {
  text: string
  options: string[]
}

export interface MlText {
  text: string
  options: string[]
  explanation: string | null
}

// Malayalam runs longer than English, so these are looser than the English limits.
const MAX_TEXT = 900
const MAX_OPTION = 360
const MAX_EXPLANATION = 700

const tidy = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()

export const hasMalayalamScript = (s: string) => /[ഀ-ൿ]/.test(s)

/** A short stamp of the English question and its options. Any change to either gives another stamp. */
export function fingerprint(q: EnglishQuestion): string {
  const s = JSON.stringify([tidy(q.text), q.options.map(tidy)])
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return `${(h >>> 0).toString(16)}-${s.length}`
}

/** A complete Malayalam version (question and every option), trimmed to the limits; null if anything is missing. */
export function completeMl(english: EnglishQuestion, ml: { textMl?: string | null; optionsMl?: (string | null)[] | null; explanationMl?: string | null }): MlText | null {
  const text = tidy(ml.textMl).slice(0, MAX_TEXT)
  const options = (ml.optionsMl ?? []).map((o) => tidy(o).slice(0, MAX_OPTION))
  if (!text || options.length !== english.options.length || options.some((o) => !o)) return null
  return { text, options, explanation: tidy(ml.explanationMl).slice(0, MAX_EXPLANATION) || null }
}

/** The Malayalam a STUDENT may see: complete, approved, and approved against this very English. */
export function approvedMl(q: EnglishQuestion & MlFields): MlText | null {
  if (!q.mlApprovedFor || q.mlApprovedFor !== fingerprint(q)) return null
  return completeMl(q, q)
}

export const isApproved = (q: EnglishQuestion & MlFields) => approvedMl(q) !== null

/** The Malayalam columns, to carry along when a question is copied into a quiz or an exam. */
export function mlFieldsOf(q: MlFields): Required<MlFields> & { optionsMl: string[] } {
  return { textMl: q.textMl ?? null, optionsMl: q.optionsMl ?? [], explanationMl: q.explanationMl ?? null, mlApprovedFor: q.mlApprovedFor ?? null, mlNote: q.mlNote ?? null }
}

/** Numbers (years, dates, articles, amounts) in a line, in a comparable form. */
const numbersIn = (s: string) => (s.replace(/(\d),(?=\d)/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).sort().join(' ')

/**
 * What a machine can check about a translation: every number in the question and in each option must be the
 * same, and no two options may have become the same. Returns what a person should look at.
 */
export function translationProblems(english: EnglishQuestion, ml: MlText): string[] {
  const problems: string[] = []
  if (numbersIn(english.text) !== numbersIn(ml.text)) problems.push('numbers differ in the question')
  english.options.forEach((o, i) => {
    if (numbersIn(o) !== numbersIn(ml.options[i] ?? '')) problems.push(`numbers differ in option ${'ABCD'[i] ?? i + 1}`)
  })
  if (new Set(ml.options.map((o) => o.toLowerCase())).size !== ml.options.length) problems.push('two Malayalam options are the same')
  return problems
}

/** Days whose quick check still has a question students can't read in Malayalam (none yet, or not approved). */
export function daysWithoutMalayalam(quiz: readonly (EnglishQuestion & MlFields & { dayNumber: number; answer: string | null })[]): number[] {
  // Old fill-in-the-blank questions (answer set) are no longer asked.
  return [...new Set(quiz.filter((q) => q.answer === null && !isApproved(q)).map((q) => q.dayNumber))].sort((a, b) => a - b)
}
