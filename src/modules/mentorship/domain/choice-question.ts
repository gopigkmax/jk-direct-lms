/**
 * Multiple-choice quick-check questions: a question and exactly four options, one of them right. Pure, ZERO I/O.
 */
import { shuffle } from './quiz'
import { MentorshipValidationError } from './programme'

export const OPTIONS_PER_QUESTION = 4

export interface ChoiceQuestionInput {
  text?: string | null
  options?: (string | null | undefined)[] | null
  correctIndex?: number | null
  explanation?: string | null
}

export interface ChoiceQuestion {
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
}

const tidy = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
const same = (s: string) => tidy(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '')

/**
 * A question as the director or the AI wrote it → the stored shape: a question, four different options that
 * are all filled in, and which one is right.
 */
export function normalizeChoiceQuestion(input: ChoiceQuestionInput): ChoiceQuestion {
  const text = tidy(input.text)
  if (!text) throw new MentorshipValidationError('the question is required')
  if (text.length > 400) throw new MentorshipValidationError('the question must be 400 characters or fewer')
  const options = (input.options ?? []).map(tidy)
  if (options.length !== OPTIONS_PER_QUESTION || options.some((o) => !o)) throw new MentorshipValidationError(`fill in all ${OPTIONS_PER_QUESTION} options`)
  if (options.some((o) => o.length > 160)) throw new MentorshipValidationError('keep each option to 160 characters or fewer')
  if (new Set(options.map(same)).size !== options.length) throw new MentorshipValidationError('two options are the same')
  const correctIndex = input.correctIndex
  if (typeof correctIndex !== 'number' || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= OPTIONS_PER_QUESTION) {
    throw new MentorshipValidationError('pick the right option')
  }
  const explanation = tidy(input.explanation).slice(0, 300) || null
  return { text, options, correctIndex, explanation }
}

/** The same question with its options in a random order (so the right one is not always in the same place). */
export function shuffleOptions(q: ChoiceQuestion, random: () => number = Math.random): ChoiceQuestion {
  const order = shuffle(q.options.map((_, i) => i), random)
  return { ...q, options: order.map((i) => q.options[i]), correctIndex: order.indexOf(q.correctIndex) }
}
