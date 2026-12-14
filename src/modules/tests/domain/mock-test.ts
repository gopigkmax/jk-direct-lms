/**
 * MOCK TESTS domain — pure logic, ZERO I/O. PSC-style multiple choice papers:
 * 1 mark for every right answer, 1/3 mark deducted for every wrong one, nothing
 * for a question left blank.
 */

export const NEGATIVE_MARK = 1 / 3

export interface QuestionEntity {
  id: string
  testId: string
  position: number
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
}

export interface MockTestEntity {
  id: string
  courseId: string
  title: string
  durationMinutes: number | null
  createdAt: Date
}

export interface AttemptEntity {
  id: string
  testId: string
  appUserId: string
  score: number
  total: number
  correct: number
  wrong: number
  answers: (number | null)[]
  createdAt: Date
}

export class TestValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TestValidationError'
  }
}

export class TestConflictError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TestConflictError'
  }
}

export class TestNotFoundError extends Error {
  constructor(id: string) {
    super(`test ${id} not found`)
    this.name = 'TestNotFoundError'
  }
}

export function normalizeNewTest(input: { title?: string | null; durationMinutes?: number | string | null }) {
  const title = (input.title ?? '').trim().replace(/\s+/g, ' ')
  if (!title) throw new TestValidationError('title is required')
  if (title.length > 200) throw new TestValidationError('title must be 200 characters or fewer')
  const raw = input.durationMinutes
  let durationMinutes: number | null = null
  if (raw !== null && raw !== undefined && String(raw).trim() !== '') {
    const n = Number(raw)
    if (!Number.isInteger(n) || n < 1 || n > 600) {
      throw new TestValidationError('time limit must be a whole number of minutes (1–600)')
    }
    durationMinutes = n
  }
  return { title, durationMinutes }
}

export function normalizeNewQuestion(input: {
  text?: string | null
  options?: (string | null | undefined)[] | null
  correctIndex?: number | null
  explanation?: string | null
}) {
  const text = (input.text ?? '').trim()
  if (!text) throw new TestValidationError('question is required')
  if (text.length > 2000) throw new TestValidationError('question is too long')
  const options = (input.options ?? []).map((o) => (o ?? '').trim()).filter((o) => o.length > 0)
  if (options.length < 2 || options.length > 6) {
    throw new TestValidationError('give between 2 and 6 answer choices')
  }
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) {
    throw new TestValidationError('answer choices must be different from each other')
  }
  const correctIndex = input.correctIndex
  if (typeof correctIndex !== 'number' || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
    throw new TestValidationError('pick which choice is correct')
  }
  const explanation = (input.explanation ?? '').trim() || null
  return { text, options, correctIndex, explanation }
}

/**
 * Mark one attempt. `answers[i]` is the chosen option index for question i, or
 * null / out of range for "not answered" (never counted as wrong). The score is
 * rounded to 2 decimals and never goes below zero.
 */
export function scoreAttempt(
  questions: Pick<QuestionEntity, 'correctIndex' | 'options'>[],
  answers: (number | null | undefined)[],
): { score: number; total: number; correct: number; wrong: number; unanswered: number } {
  let correct = 0
  let wrong = 0
  questions.forEach((q, i) => {
    const a = answers[i]
    if (typeof a !== 'number' || !Number.isInteger(a) || a < 0 || a >= q.options.length) return
    if (a === q.correctIndex) correct += 1
    else wrong += 1
  })
  const raw = correct - wrong * NEGATIVE_MARK
  return {
    score: Math.max(0, Math.round(raw * 100) / 100),
    total: questions.length,
    correct,
    wrong,
    unanswered: questions.length - correct - wrong,
  }
}
