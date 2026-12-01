/**
 * What the AI drafts from a day's handwritten notes: the topic, 5–7 key facts and
 * a 5-question quick check. The prompt, the answer shape and the cleanup. Pure.
 */
import { z } from 'zod'
import { normalizeNewQuestion } from '@/modules/tests/domain/mock-test'

/** OpenAI strict mode: every field required, `.nullable()` for "not there". */
export const DayContentSchema = z.object({
  title: z.string().nullable(),
  title_ml: z.string().nullable(),
  key_facts: z.array(z.string()),
  questions: z.array(
    z.object({
      text: z.string(),
      options: z.array(z.string()),
      correct_index: z.number().int(),
      explanation: z.string(),
    }),
  ),
})

export const DAY_CONTENT_SYSTEM_PROMPT = `You are an expert Kerala PSC exam coach. You are given a student's day of study: handwritten notes (a PDF or photos, in English and/or Malayalam).
Read ALL pages, then produce:
- "title": the main topic of the notes as a short English topic name (under 80 characters), usually the heading at the top of the first page. If it is written in Malayalam, translate it and keep proper names.
- "title_ml": the heading exactly as written in Malayalam if the notes have a Malayalam heading, otherwise null.
- "key_facts": 5 to 7 must-remember facts taken from the notes, each one short and complete (one line, under 140 characters), written the way a PSC aspirant should memorise them (names, dates, numbers, articles, firsts).
- "questions": exactly 5 PSC-style multiple-choice questions on the most exam-likely points of THESE notes. Each has 4 clearly different options, exactly one correct, "correct_index" (0 to 3) and a one-sentence "explanation" of why it is right. Questions can be in English; use Malayalam only for names the notes give in Malayalam.
Rules: use ONLY what the notes say; never invent facts, dates or names. If a page is unreadable, skip it. If the whole file is unreadable or empty, return empty arrays and null titles.`

export interface DayContent {
  title: string | null
  titleMl: string | null
  keyFacts: string[]
  questions: { text: string; options: string[]; correctIndex: number; explanation: string | null }[]
  /** Which reader produced it: the AI, or the basic offline one. */
  source?: 'ai' | 'offline'
}

function tidy(raw: string | null | undefined, max: number): string | null {
  const t = (raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'“‘]+|["'”’.:;,\-–]+$/g, '')
    .trim()
  return t ? t.slice(0, max) : null
}

/** The model's draft → clean content. Invalid questions are dropped, never guessed at. */
export function normalizeDayContent(raw: z.infer<typeof DayContentSchema>): DayContent {
  const keyFacts = raw.key_facts.map((f) => tidy(f, 200)).filter((f): f is string => Boolean(f)).slice(0, 7)
  const questions: DayContent['questions'] = []
  for (const q of raw.questions) {
    try {
      questions.push(normalizeNewQuestion({ text: q.text, options: q.options, correctIndex: q.correct_index, explanation: q.explanation }))
    } catch {
      // A malformed question is skipped; the rest still ship.
    }
    if (questions.length === 5) break
  }
  return { title: tidy(raw.title, 160), titleMl: tidy(raw.title_ml, 160), keyFacts, questions, source: 'ai' }
}
