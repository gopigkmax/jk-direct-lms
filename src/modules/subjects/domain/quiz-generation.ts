/**
 * AI-generated quizzes from a subject's notes — pure logic, ZERO I/O.
 *
 * Two uses of one generator:
 *  - a STAFF DRAFT: an unpublished quiz the staff check, edit and publish like any other;
 *  - a STUDENT PRACTICE quiz: private to the student who made it, never reviewed, so it is
 *    labelled "practice" and capped per day.
 * The prompt, the answer shape, the request rules and the cleanup live here.
 */
import { z } from 'zod'
import { optionKey } from '@/modules/shared/option-key'
import { normalizeNewQuestion } from '@/modules/tests/domain/mock-test'
import { SubjectConflictError, SubjectValidationError } from './subjects'

export type QuizKind = 'staff' | 'practice'
export type Difficulty = 'easy' | 'medium' | 'hard'
export type QuizLanguage = 'en' | 'ml'

export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard']

/** How many questions each kind may ask for. */
export const QUESTION_COUNTS: Record<QuizKind, { min: number; max: number; default: number }> = {
  staff: { min: 5, max: 25, default: 10 },
  practice: { min: 5, max: 10, default: 5 },
}

/** Practice quizzes a student may make per day (India time). Each one is an AI call. */
export const PRACTICE_DAILY_LIMIT = 5

export interface GenerateRequest {
  count: number
  difficulty: Difficulty
  language: QuizLanguage
}

/** Validates what the browser asked for; anything missing takes the default. */
export function normalizeGenerateRequest(input: { count?: unknown; difficulty?: unknown; language?: unknown }, kind: QuizKind, subjectKey: string): GenerateRequest {
  const limits = QUESTION_COUNTS[kind]
  let count = limits.default
  if (input.count !== undefined && input.count !== null && input.count !== '') {
    const n = Number(input.count)
    if (!Number.isInteger(n) || n < limits.min || n > limits.max) throw new SubjectValidationError(`ask for ${limits.min} to ${limits.max} questions`)
    count = n
  }
  let difficulty: Difficulty = 'medium'
  if (input.difficulty !== undefined && input.difficulty !== null && input.difficulty !== '') {
    if (!DIFFICULTIES.includes(input.difficulty as Difficulty)) throw new SubjectValidationError('pick easy, medium or hard')
    difficulty = input.difficulty as Difficulty
  }
  let language: QuizLanguage = subjectKey === 'malayalam' ? 'ml' : 'en'
  if (input.language !== undefined && input.language !== null && input.language !== '') {
    if (input.language !== 'en' && input.language !== 'ml') throw new SubjectValidationError('pick English or Malayalam')
    language = input.language
  }
  return { count, difficulty, language }
}

/** Start of the India-time day `now` falls in, as a UTC instant. */
export function startOfIstDay(now: Date): Date {
  const IST_MS = 5.5 * 60 * 60 * 1000
  const local = new Date(now.getTime() + IST_MS)
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - IST_MS)
}

/** Throws once a student has made today's share of practice quizzes. */
export function assertPracticeAllowance(madeToday: number): void {
  if (madeToday >= PRACTICE_DAILY_LIMIT) {
    throw new SubjectConflictError(`you have made ${PRACTICE_DAILY_LIMIT} practice quizzes today. Come back tomorrow for more`)
  }
}

/** OpenAI strict mode: every field required. */
export const GeneratedQuizSchema = z.object({
  questions: z.array(
    z.object({
      text: z.string(),
      options: z.array(z.string()),
      correct_index: z.number().int(),
      explanation: z.string(),
    }),
  ),
})

const DIFFICULTY_TEXT: Record<Difficulty, string> = {
  easy: 'EASY: direct recall of the clearest facts (names, dates, firsts).',
  medium: 'MEDIUM: the mix a real Kerala PSC prelims paper has — recall plus some "which of these is correct" and matching-style questions.',
  hard: 'HARD: close distractors, statement-based questions ("which of the following statements are correct"), and less obvious details from the notes.',
}

/** The instructions for the model. */
export function quizSystemPrompt(subjectName: string, req: GenerateRequest): string {
  const lang =
    req.language === 'ml'
      ? 'Write every question, option and explanation in Malayalam (മലയാളം).'
      : 'Write in clear simple English. Keep proper names exactly as the notes give them (Malayalam names may stay in Malayalam).'
  return `You are an expert Kerala PSC exam setter. You are given study notes for the subject "${subjectName}" (typed text, a PDF or photos; English and/or Malayalam, possibly handwritten).
Read ALL of it, then write exactly ${req.count} multiple-choice questions on the most exam-likely points of THESE notes.
Difficulty: ${DIFFICULTY_TEXT[req.difficulty]}
Each question has exactly 4 clearly different options, exactly one correct, "correct_index" (0 to 3) and a one-sentence "explanation" saying why it is right, citing the fact from the notes.
Spread the questions across the whole of the notes, not just the first page. Vary where the correct answer sits.
${lang}
Rules: use ONLY what the notes say; never invent facts, dates or names. If you cannot find enough material, return fewer questions rather than guessing. If the notes are unreadable or empty, return an empty array. Never repeat a question from the "already asked" list.`
}

/** The user turn: the typed notes (if any) and what not to ask again. */
export function quizUserPrompt(input: { noteTitle: string; body: string | null; avoid: string[] }): string {
  const parts = [`Notes: "${input.noteTitle}"`]
  if (input.body) parts.push(`---\n${input.body}\n---`)
  else parts.push('The notes are in the attached file.')
  if (input.avoid.length) parts.push(`Already asked (do not repeat these or ask the same fact the same way):\n${input.avoid.map((t) => `- ${t}`).join('\n')}`)
  return parts.join('\n\n')
}

export interface GeneratedQuestion {
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
}

const key = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * The model's draft → questions safe to save. A question is dropped (never repaired by
 * guessing) when it is malformed, has anything but 4 distinct options, an answer out of
 * range, or repeats another question here or in `avoid`.
 */
export function normalizeGeneratedQuestions(raw: z.infer<typeof GeneratedQuizSchema>, max: number, avoid: string[] = []): GeneratedQuestion[] {
  const seen = new Set(avoid.map(key))
  const out: GeneratedQuestion[] = []
  for (const q of raw.questions) {
    if (out.length >= max) break
    if (!Array.isArray(q.options) || q.options.length !== 4) continue
    const opts = q.options.map((o) => (o ?? '').trim())
    if (new Set(opts.map(optionKey)).size !== 4 || opts.some((o) => !o)) continue
    if (!Number.isInteger(q.correct_index) || q.correct_index < 0 || q.correct_index > 3) continue
    let clean: GeneratedQuestion
    try {
      clean = normalizeNewQuestion({ text: q.text, options: opts, correctIndex: q.correct_index, explanation: q.explanation })
    } catch {
      continue
    }
    const k = key(clean.text)
    if (!k || seen.has(k)) continue
    seen.add(k)
    out.push(clean)
  }
  return out
}

/** The quiz's name: the note's title, marked for what it is. */
export function generatedQuizTitle(noteTitle: string, kind: QuizKind, n: number): string {
  const base = noteTitle.trim().slice(0, 120) || 'Notes'
  return kind === 'practice' ? `Practice · ${base}${n > 1 ? ` (${n})` : ''}` : `${base}${n > 1 ? ` · set ${n}` : ''}`
}
