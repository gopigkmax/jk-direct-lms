/**
 * Reading uploaded PDFs into crash course topics — pure logic, ZERO I/O. One file is one topic: the AI
 * names it from the heading printed on the pages and copies every question.
 */
import { z } from 'zod'
import { normalizeReadQuestions, type ReadQuestion } from '@/modules/exam-papers/domain/paper-reading'
import { MAX_TOPIC_QUESTIONS } from './crash-course'

/** OpenAI strict mode: every field required; nullable rather than optional. */
export const ReadTopicsSchema = z.object({
  topics: z.array(
    z.object({
      /** The topic's heading as printed; null when these pages carry on the previous topic. */
      title: z.string().nullable(),
      questions: z.array(z.object({ text: z.string(), options: z.array(z.string()), correct_index: z.number().int().nullable(), answer_printed: z.boolean(), explanation: z.string().nullable() })),
    }),
  ),
})
export type ReadTopics = z.infer<typeof ReadTopicsSchema>

export function readTopicsSystemPrompt(examName: string, existingTitles: string[] = []): string {
  return `You are turning uploaded study material into topic-wise online multiple-choice exams for Kerala PSC aspirants (preparing for: ${examName}).
The attachment is a question set, or some pages of one (a PDF or photos; English and/or Malayalam). The whole file is ONE topic: return a single entry, even when there are several section headings.
"title": the topic's name taken from the main heading printed above the questions (for example "Company Law", "Banking Regulation Act"), always written in ENGLISH (translate a Malayalam heading) and under 60 characters.${existingTitles.length ? ` Topics already made: ${JSON.stringify(existingTitles)}. When a heading means the same subject as one of these, in any language, return that name exactly.` : ''} If the pages have no heading, return null for "title".
Copy EVERY multiple-choice question in the order printed, exactly as written: keep the original language and wording, fix only obvious line-break or spacing damage. Leave out the question numbers and the option letters (A/B/C/D).
Each question has its 4 options in printed order.
"correct_index" (0 to 3): the answer marked on the paper or given in its answer key. If the file marks none, choose the best answer yourself as an expert on Kerala PSC exams, so that no question is left out.
"answer_printed": true only when the file itself marks or lists that answer; false when you chose it.
"explanation": one short sentence on why the answer is right, or null.
Skip anything that is not a multiple-choice question. If the attachment is unreadable or holds no questions, return an empty array. Never invent questions.`
}

/** A heading printed in capitals ("COMPANY LAW") reads better as "Company Law". */
const tidy = (t: string) => (/^[A-Z0-9 &,.'()-]+$/.test(t) && /[A-Z]{2}/.test(t) ? t.toLowerCase().replace(/(^|[ (-])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase()) : t)

export interface ReadTopic {
  title: string
  /** `checkAnswer`: the file did not mark it, so the AI chose. */
  questions: (ReadQuestion & { checkAnswer?: boolean })[]
}

const key = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()

/** A readable name from a file name ("company-law_set1.pdf" → "company law set1"), for pages with no heading. */
export function titleFromFile(filename: string): string {
  const name = filename.replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[_-]+/g, ' ').trim()
  return name.slice(0, 60) || 'Topic'
}

/**
 * The model's answers for the page groups of one file, in page order, put together as ONE topic: one upload
 * is one topic, whatever headings are printed inside it. It is named by the first heading found. Malformed
 * questions, questions without a sure answer, and repeats are dropped (counted in `skipped`).
 */
export function joinReadTopics(parts: ReadTopics[], fallbackTitle: string): { topics: ReadTopic[]; skipped: number } {
  const groups = parts.flatMap((p) => p.topics)
  const title = tidy(groups.map((t) => (t.title ?? '').trim()).find(Boolean)?.slice(0, 60) ?? fallbackTitle)
  const raw = groups.flatMap((t) => t.questions)
  const guessed = new Set(raw.filter((q) => !q.answer_printed).map((q) => key(q.text)))
  const read = normalizeReadQuestions({ questions: raw.map((q) => ({ ...q, number: null })), duration_minutes: null, paper_code: null, booklet_code: null }, { room: MAX_TOPIC_QUESTIONS })
  const questions = read.questions.map(({ text, options, correctIndex, explanation }) => ({ text, options, correctIndex, explanation, checkAnswer: guessed.has(key(text)) }))
  return { topics: questions.length > 0 ? [{ title, questions }] : [], skipped: read.skipped }
}

/**
 * Reads pages in one go; when that fails in a way smaller pieces may not (`canSplit`), reads each half,
 * down to single pages. A page that still fails is listed by its number (from 1) and the rest are kept.
 */
export async function readInPieces<P, R>(pages: P[], ask: (pages: P[]) => Promise<R>, canSplit: (err: unknown) => boolean, first = 1): Promise<{ parts: R[]; unread: number[] }> {
  try {
    return { parts: [await ask(pages)], unread: [] }
  } catch (err) {
    if (!canSplit(err)) throw err
    if (pages.length === 1) return { parts: [], unread: [first] }
    const half = Math.ceil(pages.length / 2)
    // One after the other: the groups already run side by side.
    const a = await readInPieces(pages.slice(0, half), ask, canSplit, first)
    const b = await readInPieces(pages.slice(half), ask, canSplit, first + half)
    return { parts: [...a.parts, ...b.parts], unread: [...a.unread, ...b.unread] }
  }
}

/** A sensible time limit for a topic read from a file: about a minute a question, 5–120. */
export const minutesFor = (questions: number): number => Math.min(120, Math.max(5, questions))

export { key as topicKey }
