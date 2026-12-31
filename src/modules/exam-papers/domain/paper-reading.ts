/**
 * Reading a question paper's PDF with AI — pure logic, ZERO I/O. The model copies the paper's
 * multiple-choice questions out as they are written; staff check the draft before publishing.
 */
import { z } from 'zod'
import { BOOKLETS, type AnswerKey, type Booklet } from './answer-key'
import { ExamPaperValidationError, MAX_PAPER_QUESTIONS, normalizePaperQuestion } from './exam-papers'

/** OpenAI strict mode: every field required; nullable rather than optional. */
export const ReadPaperSchema = z.object({
  questions: z.array(
    z.object({
      text: z.string(),
      options: z.array(z.string()),
      correct_index: z.number().int().nullable(),
      explanation: z.string().nullable(),
      /** The number printed beside the question; the answer key is matched on it. */
      number: z.number().int().nullable(),
    }),
  ),
  /** From the paper's cover: the time allowed, the question paper code and the booklet letter. */
  duration_minutes: z.number().int().nullable(),
  paper_code: z.string().nullable(),
  booklet_code: z.string().nullable(),
})

export type ReadPaper = z.infer<typeof ReadPaperSchema>

export function readPaperSystemPrompt(examName: string, year: number): string {
  return `You are copying a Kerala PSC question paper ("${examName}", ${year}) into a quiz.
The paper is attached (a PDF, photos, or its pages as images; English and/or Malayalam).
Copy EVERY multiple-choice question in the order printed, letter for letter: keep the original language, wording and spelling (write Malayalam in normal Unicode Malayalam, exactly as it looks on the page — never paraphrase or fill in from memory), fix only obvious line-break or spacing damage. Leave out the question numbers and the option letters (A/B/C/D) from the texts.
"number": the question number printed beside the question.
Each question has its 4 options in printed order. If one is missing or cannot be read, still copy the question with the options that are there: never leave a question out for that, and never make an option up.
"correct_index" (0 to 3): ONLY the answer marked on the paper or given in an answer key inside the attachment. A PSC question paper has no key: then return null. NEVER work the answer out yourself.
"explanation": null unless the attachment itself gives one.
"duration_minutes": the time allowed, as printed on the cover (for example "Time: 90 minutes" or "സമയം: 90 മിനിറ്റ്"); null if not printed or these pages do not include the cover.
"paper_code": the question paper code as printed (for example "85/26-M"); null if not seen.
"booklet_code": the question booklet alpha code of this paper (A, B, C or D); null if not seen.
Skip anything that is not a multiple-choice question. If the attachment is unreadable or not a question paper, return an empty array. Never invent questions.`
}

/**
 * The page groups of one paper put back together. A question cut by a group's edge can come twice:
 * the copy with all four choices is kept.
 */
export function joinReadParts(parts: ReadPaper[]): ReadPaper {
  const questions: ReadPaper['questions'] = []
  const at = new Map<number, number>()
  const filled = (q: ReadPaper['questions'][number]) => q.options.filter((o) => o.trim()).length * 10_000 + q.text.length
  for (const q of parts.flatMap((p) => p.questions)) {
    const i = q.number === null ? undefined : at.get(q.number)
    if (i === undefined) {
      if (q.number !== null) at.set(q.number, questions.length)
      questions.push(q)
    } else if (filled(q) > filled(questions[i])) questions[i] = q
  }
  const first = <K extends 'duration_minutes' | 'paper_code' | 'booklet_code'>(key: K): ReadPaper[K] => parts.find((p) => p[key] !== null && p[key] !== '')?.[key] ?? null
  return { questions, duration_minutes: first('duration_minutes'), paper_code: first('paper_code'), booklet_code: first('booklet_code') }
}

export interface ReadQuestion {
  text: string
  options: string[]
  /** -1 while no answer is known: only on a question waiting for staff to complete it (`keepOpen`), never saved. */
  correctIndex: number
  explanation: string | null
}

export interface ReadPaperQuestion extends ReadQuestion {
  number: number | null
  deleted: boolean
}

// Signs that change what a question asks are kept: "5 + 3" is not "5 - 3".
export const textKey = (t: string) => t.toLowerCase().replace(/[‐-―−]/g, '-').replace(/[^\p{L}\p{M}\p{N}+\-×÷*/=<>%^√|]+/gu, ' ').trim()

/** Why a question on the paper was not added. */
export type LeftOutReason = 'no_answer' | 'incomplete' | 'repeat' | 'in_exam' | 'no_room' | 'not_read' | 'page_unread'
export interface LeftOut {
  number: number | null
  text: string
  reason: LeftOutReason
}

/** Papers reuse a stem ("Find the odd one"): a repeat has the same words AND (all but one of) the same choices. */
function repeats(a: { text: string; options: string[] }, b: { text: string; options: string[] }): boolean {
  if (textKey(a.text) !== textKey(b.text)) return false
  const theirs = new Set(b.options.map(textKey))
  return a.options.filter((o) => theirs.has(textKey(o))).length >= Math.min(a.options.length, b.options.length) - 1
}

/** Which booklet's column of the key this paper is: what its cover says, else its file name ("85-26-M (A).pdf"). */
export function bookletOf(read: string | null, filename: string | null): Booklet | null {
  const printed = (read ?? '').trim().toUpperCase()
  if ((BOOKLETS as readonly string[]).includes(printed)) return printed as Booklet
  const named = /(?:\(\s*(?:set[\s-]*)?|[-_ ])([A-D])\s*\)?(?:_\d+)?\.pdf$/i.exec(filename ?? '')
  return named ? (named[1].toUpperCase() as Booklet) : null
}

export interface ReadOptions {
  /** Texts already on the paper: repeats of these are dropped. */
  existing?: string[]
  /** The same, with their choices: then a reused stem with other choices is not a repeat. */
  existingQuestions?: { text: string; options: string[] }[]
  /** Printed numbers already on the paper. */
  existingNumbers?: number[]
  room?: number
  /** PSC's final answer key: the answers then come from it alone, matched by printed number. */
  key?: { answers: AnswerKey['answers']; booklet: Booklet }
  /**
   * The questions go on a screen where staff complete them: one without a sure answer, or with a choice missing, is
   * kept in its place (answer -1, missing choices empty) instead of being left out.
   */
  keepOpen?: boolean
}

/** What was read of a question that is not complete, laid out as four choices to fill in. */
function openQuestion(q: ReadPaper['questions'][number]): ReadQuestion | null {
  const text = q.text.trim()
  if (!text) return null
  const options = [...q.options.map((o) => o.trim()), '', '', '', ''].slice(0, Math.max(4, q.options.length))
  return { text, options, correctIndex: q.correct_index !== null && options[q.correct_index] ? q.correct_index : -1, explanation: q.explanation?.trim() || null }
}

/**
 * The model's copy → questions safe to save. Dropped (never repaired by guessing): anything
 * malformed, without an answer from the paper or its key, or already on the paper.
 */
export function normalizeReadQuestions(raw: ReadPaper, options: ReadOptions = {}): { questions: ReadPaperQuestion[]; skipped: number; leftOut: LeftOut[] } {
  const { key, room = MAX_PAPER_QUESTIONS } = options
  const existing = options.existingQuestions ?? []
  const seenTexts = new Set((options.existing ?? []).map(textKey))
  const seenNumbers = new Set(options.existingNumbers ?? [])
  const out: ReadPaperQuestion[] = []
  const leftOut: LeftOut[] = []
  const leave = (q: ReadPaper['questions'][number], reason: LeftOutReason) => leftOut.push({ number: q.number, text: q.text.trim().slice(0, 120), reason })
  for (const q of raw.questions) {
    const number = q.number !== null && q.number > 0 ? q.number : null
    const answer = key ? (number === null ? undefined : key.answers.get(number)?.[key.booklet]) : (q.correct_index ?? undefined)
    if (out.length >= room || (answer === undefined && !options.keepOpen)) {
      leave(q, answer === undefined && !options.keepOpen ? 'no_answer' : 'no_room')
      continue
    }
    const deleted = answer === 'deleted'
    let clean: ReadQuestion
    try {
      clean = normalizePaperQuestion({ text: q.text, options: q.options, correctIndex: answer === 'deleted' ? 0 : (answer ?? -1), explanation: q.explanation })
    } catch {
      const open = options.keepOpen ? openQuestion(q) : null
      if (!open) {
        leave(q, 'incomplete')
        continue
      }
      clean = open
    }
    const t = textKey(clean.text)
    // With a key the printed number tells questions apart (PSC repeats stems like "Find the odd one").
    const known = key ? seenNumbers.has(number!) : seenTexts.has(t) || existing.some((e) => repeats(e, clean))
    if (!t || known || (!key && out.some((o) => repeats(o, clean)))) {
      leave(q, !t ? 'incomplete' : known ? 'in_exam' : 'repeat')
      continue
    }
    if (number !== null) seenNumbers.add(number)
    out.push({ ...clean, number, deleted })
  }
  return { questions: out, skipped: leftOut.length, leftOut }
}

/**
 * The same reading for a paper the director uploads for one of the app's own exams (a weekly exam, a
 * Smart Topics exam): copy its multiple-choice questions out so students can take them in the app.
 */
export function readQuestionPaperSystemPrompt(label: string): string {
  return `You are copying a question paper ("${label}") into an online multiple-choice exam for Kerala PSC aspirants.
The paper is attached (a PDF or photos; English and/or Malayalam; it may be handwritten).
Copy EVERY multiple-choice question in the order printed, exactly as written: keep the original language and wording, fix only obvious line-break or spacing damage. Leave out the question numbers and the option letters (A/B/C/D).
Each question has its 4 options in printed order. If one is missing or cannot be read, still copy the question with the options that are there: never leave a question out for that, and never make an option up.
"correct_index" (0 to 3): the answer marked on the paper or given in its answer key, if there is one. If not, give the answer you are certain of as an expert on Kerala PSC exams; if you are not certain, return null.
"explanation": one short sentence on why the answer is right, in the same language as the question, or null.
"number": the question number printed beside the question, or null. "duration_minutes", "paper_code" and "booklet_code": null.
Skip anything that is not a multiple-choice question. If the attachment is unreadable or not a question paper, return an empty array. Never invent questions.`
}

const MAX_CHECKED = 1000

/**
 * The questions staff checked on screen and pressed Save on. They come back from the browser, so each is
 * checked again; one that is not complete stops the save and is named by its place in the list.
 */
export function checkedQuestions(input: unknown, options: Pick<ReadOptions, 'existingQuestions' | 'room'> = {}): { questions: ReadQuestion[]; skipped: number; leftOut: LeftOut[] } {
  if (!Array.isArray(input) || input.length === 0) throw new ExamPaperValidationError('there are no questions to save')
  if (input.length > MAX_CHECKED) throw new ExamPaperValidationError(`save at most ${MAX_CHECKED} questions at a time`)
  const clean = input.map((q: Partial<Record<keyof ReadQuestion, unknown>> | null, i) => {
    try {
      return normalizePaperQuestion({
        text: typeof q?.text === 'string' ? q.text : '',
        options: Array.isArray(q?.options) ? q.options.map((o) => (typeof o === 'string' ? o : '')) : [],
        correctIndex: typeof q?.correctIndex === 'number' ? q.correctIndex : -1,
        explanation: typeof q?.explanation === 'string' ? q.explanation : null,
      })
    } catch (e) {
      throw new ExamPaperValidationError(`question ${i + 1}: ${e instanceof Error ? e.message : 'check it'}`)
    }
  })
  const raw = clean.map((q) => ({ text: q.text, options: q.options, correct_index: q.correctIndex, explanation: q.explanation, number: null }))
  const out = normalizeReadQuestions({ questions: raw, duration_minutes: null, paper_code: null, booklet_code: null }, options)
  if (out.questions.length === 0) throw new ExamPaperValidationError(options.room !== undefined && options.room <= 0 ? 'this exam is full' : 'these questions are already in this exam')
  return { questions: out.questions.map(({ text, options: o, correctIndex, explanation }) => ({ text, options: o, correctIndex, explanation })), skipped: out.skipped, leftOut: out.leftOut }
}
