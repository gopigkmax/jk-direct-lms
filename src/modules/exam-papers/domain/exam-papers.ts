/**
 * PREVIOUS YEAR PAPERS domain — pure logic, ZERO I/O.
 *
 * Papers belong to an EXAM NAME ("LDC"), not to one dated exam: the same exam comes round every
 * cycle, so its papers carry over. A dated exam (exam_date) finds its papers by the slug of its
 * title — `examKeyOf`. Marking is the PSC rule shared with mock tests (src/modules/tests/domain).
 */
import { normalizeNewQuestion } from '@/modules/tests/domain/mock-test'

export { scoreAttempt } from '@/modules/tests/domain/mock-test'

export interface PscExamEntity {
  id: string
  key: string
  name: string
}

export interface ExamPaperEntity {
  id: string
  examId: string
  year: number
  title: string
  published: boolean
  filename: string | null
  contentType: string | null
  source: string | null
  /** Time allowed in minutes; null = untimed. */
  durationMinutes: number | null
  createdAt: Date
}

export interface PaperQuestion {
  id: string
  paperId: string
  position: number
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
  /** The number printed on the PSC paper; null for a typed question. */
  number: number | null
  /** Deleted in PSC's final key: kept for staff, never asked or scored. */
  deleted: boolean
}

export class ExamPaperValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ExamPaperValidationError'
  }
}

export class ExamPaperNotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found`)
    this.name = 'ExamPaperNotFoundError'
  }
}

/** Questions in a "mixed from all years" quiz. */
export const MIXED_QUIZ_SIZE = 20
/** Most questions one paper may hold (a PSC paper has 100). */
export const MAX_PAPER_QUESTIONS = 150
/** The earliest year a paper may carry. */
export const FIRST_PAPER_YEAR = 1980

/**
 * The address-safe key of an exam name: "LDC" → "ldc", "Village Field Assistant" →
 * "village-field-assistant", "LD Clerk (Thrissur)" → "ld-clerk-thrissur". Malayalam letters
 * are kept; everything else between words becomes one dash.
 */
export function examKeyOf(name: string): string {
  return name
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

export function normalizeExamName(name: unknown): { name: string; key: string } {
  const clean = String(name ?? '').trim().replace(/\s+/g, ' ')
  if (!clean) throw new ExamPaperValidationError('give the exam’s name')
  if (clean.length > 120) throw new ExamPaperValidationError('the exam’s name must be 120 characters or fewer')
  const key = examKeyOf(clean)
  if (!key) throw new ExamPaperValidationError('the exam’s name needs letters or numbers')
  return { name: clean, key }
}

/** Longest time limit a paper may carry, in minutes. */
export const MAX_DURATION_MINUTES = 300
/** How late a paper may still arrive: time for the request to travel after the clock reaches zero. */
export const SUBMIT_GRACE_SECONDS = 30

/** A time limit as typed by staff (or read from the paper): whole minutes, or null for untimed. */
export function normalizeDuration(input: unknown): number | null {
  if (input === null || input === undefined || input === '') return null
  const minutes = Number(input)
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_DURATION_MINUTES) {
    throw new ExamPaperValidationError(`the time limit must be 1–${MAX_DURATION_MINUTES} minutes, or empty for none`)
  }
  return minutes
}

/** Seconds left on a started paper, by the server's clock (negative once the time is over). */
export function secondsLeft(startedAt: Date, durationMinutes: number, now: Date): number {
  return Math.round(durationMinutes * 60 - (now.getTime() - startedAt.getTime()) / 1000)
}

/** Whether answers arriving now still count. */
export function inTime(startedAt: Date, durationMinutes: number, now: Date): boolean {
  return secondsLeft(startedAt, durationMinutes, now) >= -SUBMIT_GRACE_SECONDS
}

/** A new paper's details. The title falls back to "<exam> <year>". */
export function normalizePaperDetails(
  input: { year?: unknown; title?: unknown; source?: unknown },
  examName: string,
  thisYear: number,
): { year: number; title: string; source: string | null } {
  const year = Number(input.year)
  if (!Number.isInteger(year) || year < FIRST_PAPER_YEAR || year > thisYear) {
    throw new ExamPaperValidationError(`give the year the paper was set (${FIRST_PAPER_YEAR}–${thisYear})`)
  }
  const title = String(input.title ?? '').trim().replace(/\s+/g, ' ') || `${examName} ${year}`
  if (title.length > 200) throw new ExamPaperValidationError('the title must be 200 characters or fewer')
  const source = String(input.source ?? '').trim().replace(/\s+/g, ' ') || null
  if (source && source.length > 200) throw new ExamPaperValidationError('the source must be 200 characters or fewer')
  return { year, title, source }
}

/** A question for a paper: the mock-test rules, plus exactly 4 choices like a PSC paper. */
export function normalizePaperQuestion(input: {
  text?: string | null
  options?: (string | null | undefined)[] | null
  correctIndex?: number | null
  explanation?: string | null
}) {
  try {
    const q = normalizeNewQuestion(input)
    if (q.options.length !== 4) throw new ExamPaperValidationError('a paper question has 4 choices: fill all four')
    return q
  } catch (e) {
    if (e instanceof ExamPaperValidationError) throw e
    throw new ExamPaperValidationError(e instanceof Error ? e.message : 'that question is not valid')
  }
}

/** The answers as sent by the browser → one entry per question: a choice index or null. */
export function cleanAnswers(raw: unknown, count: number): (number | null)[] {
  if (!Array.isArray(raw)) throw new ExamPaperValidationError('answers are missing')
  return Array.from({ length: count }, (_, i) => {
    const a = raw[i]
    return typeof a === 'number' && Number.isInteger(a) && a >= 0 ? a : null
  })
}

/**
 * A mixed quiz: up to `size` questions drawn evenly at random from the given pool (all of an
 * exam's published papers). `random` is injected so tests are repeatable.
 */
export function pickMixed<T>(pool: readonly T[], size: number, random: () => number = Math.random): T[] {
  const copy = [...pool]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy.slice(0, Math.max(0, size))
}

/**
 * The questions a mixed attempt claims to have asked, checked against what the exam really has:
 * every id known, none twice, between 1 and MIXED_QUIZ_SIZE of them. Returns them in the order asked.
 */
export function resolveMixedQuestions<Q extends { id: string }>(claimed: unknown, available: readonly Q[]): Q[] {
  if (!Array.isArray(claimed) || claimed.length === 0) throw new ExamPaperValidationError('the quiz’s questions are missing')
  if (claimed.length > MIXED_QUIZ_SIZE) throw new ExamPaperValidationError('too many questions in one quiz')
  const byId = new Map(available.map((q) => [q.id, q]))
  const seen = new Set<string>()
  return claimed.map((id) => {
    const q = typeof id === 'string' ? byId.get(id) : undefined
    if (!q || seen.has(q.id)) throw new ExamPaperValidationError('this quiz has changed — start it again')
    seen.add(q.id)
    return q
  })
}

export const pct = (score: number, total: number) => (total ? Math.round((score / total) * 100) : 0)

/** Papers newest year first; within a year, oldest added first. */
export function sortPapers<P extends { year: number; createdAt: Date }>(papers: readonly P[]): P[] {
  return [...papers].sort((a, b) => b.year - a.year || a.createdAt.getTime() - b.createdAt.getTime())
}

/** Where a paper's file lives in the bucket. Built from ids the server trusts. */
export function paperFolder(paperId: string): string {
  return `exam-papers/${paperId}`
}
