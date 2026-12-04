/**
 * What the AI drafts from ALL of a day's handwritten notes: the topic, exactly 5 key facts and 5
 * fill-in-the-blank questions. Two passes: a careful first draft, then a strict check of that draft against
 * the notes that fixes or replaces anything the notes do not say. The prompts, the answer shape and the
 * cleanup live here. Pure.
 */
import { z } from 'zod'
import { isOrdinaryAnswer, normalizeBlankQuestion, type BlankQuestion } from './blank-answer'

/** How many key facts and quick-check questions a day gets. */
export const KEY_FACTS_PER_DAY = 5
export const QUESTIONS_PER_DAY = 5

/** OpenAI strict mode: every field required, `.nullable()` for "not there". */
export const DayContentSchema = z.object({
  title: z.string().nullable(),
  title_ml: z.string().nullable(),
  key_facts: z.array(z.string()),
  questions: z.array(
    z.object({
      sentence: z.string(),
      answer: z.string(),
      also_accept: z.array(z.string()),
      explanation: z.string(),
    }),
  ),
})
export type DayContentDraft = z.infer<typeof DayContentSchema>

const RULES = `Output rules:
- "title": the main topic of the notes as a short English topic name (under 80 characters), usually the heading on the first page. If it is in Malayalam, translate it and keep proper names.
- "title_ml": the heading exactly as written in Malayalam if the notes have one, otherwise null.
- "key_facts": EXACTLY ${KEY_FACTS_PER_DAY} must-remember facts. Each is one short, complete line (under 140 characters), written the way a PSC aspirant memorises it: names, dates, numbers, places, articles, firsts. Spread them across the whole of the notes, not just the first page.
- "questions": EXACTLY ${QUESTIONS_PER_DAY} fill-in-the-blank questions on the most exam-likely points.
  - "sentence": one clear statement taken from the notes with ONE gap written as _____ (five underscores). Never leave a gap that two different answers could fill correctly.
  - THE GAP IS THE FACT. This is a PSC exam, not an English paper: the gap must hide the one thing an exam would ask about that sentence: a person's name, a year or date, a number, a place, the name of an award, office, book, scheme, law, organisation or event, or a subject term (1 to 4 words). Ask yourself "what would the PSC question be?" and blank exactly that answer.
  - NEVER blank an ordinary word: a verb (awarded, given, started, founded, known, called, located, held, won), an adjective (important, famous, first, largest when the noun matters more), or a small word. Bad: "…the six fields and where each is _____." (awarded). Good: "The Nobel Prize was started by _____." (Alfred Nobel).
  - "answer": exactly what goes in the gap, spelled as in the notes (English spelling if the notes are in English).
  - "also_accept": other common correct spellings or forms of the same answer (a Malayalam spelling, an old name, an abbreviation), or an empty list. Never a different fact.
  - "explanation": one sentence from the notes that confirms the answer.
  - The answer must NOT appear anywhere else in its own sentence. Each question tests a different fact. Do not reuse a key fact word for word as a question.
  - If the notes have their own practice questions, MCQs or a "previous questions" section with the answers printed beside them, do NOT copy those questions: a student could just read the answer off that page. Test the same facts from the tables and text instead, in a sentence of your own that does not echo the printed question.
- Language: write in English. Keep Malayalam only for names the notes give only in Malayalam.
- Use ONLY what the notes say. Never invent or "correct" a fact, date or name from your own knowledge. If a page is unreadable, skip it. If nothing can be read, return empty lists and null titles.`

export const DAY_CONTENT_SYSTEM_PROMPT = `You are an expert Kerala PSC exam coach preparing one day of study from a teacher's handwritten notes (PDFs and/or photos, in English and/or Malayalam). The notes for the day may be split across several files: they are ONE topic.
Read EVERY page of EVERY file slowly and completely before writing anything. Then produce the day's content.
${RULES}`

export const DAY_CONTENT_CHECK_PROMPT = `You are the strict second reader for a Kerala PSC study day. You get the teacher's handwritten notes (every file and page for the day) and a DRAFT of the day's content that another reader wrote from them.
Read every page of the notes again, then check the draft item by item:
- Every key fact must be stated in the notes, with the exact same names, numbers and dates. Fix any detail that differs; replace any fact the notes do not support with one they do.
- Every question's answer must be exactly what the notes say fills that gap, and the sentence must allow only that one answer. Fix the sentence or the answer, or replace the question with a better one from the notes.
- Every gap must hide a FACT (name, year, number, place, award, office, book, scheme, subject term), never an ordinary verb, adjective or small word. Rewrite any question whose gap is an ordinary word so it blanks the key fact of that sentence instead.
- Make sure there are exactly ${KEY_FACTS_PER_DAY} key facts and ${QUESTIONS_PER_DAY} questions, each on a different point.
- Replace any question that copies a practice question printed in the notes with its answer, with a fresh sentence on another point.
Return the corrected content in full (the same shape as the draft).
${RULES}`

export function draftCheckRequest(draft: DayContentDraft): string {
  return `Here is the draft to check against the notes:\n${JSON.stringify(draft, null, 2)}`
}

export interface DayContent {
  title: string | null
  titleMl: string | null
  keyFacts: string[]
  questions: BlankQuestion[]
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

/** The model's draft → clean content. Invalid questions and repeats are dropped, never guessed at. */
export function normalizeDayContent(raw: DayContentDraft): DayContent {
  const keyFacts: string[] = []
  for (const f of raw.key_facts) {
    const t = tidy(f, 200)
    if (t && !keyFacts.some((k) => k.toLowerCase() === t.toLowerCase())) keyFacts.push(t)
    if (keyFacts.length === KEY_FACTS_PER_DAY) break
  }
  const questions: BlankQuestion[] = []
  for (const q of raw.questions) {
    try {
      const clean = normalizeBlankQuestion({ text: q.sentence, answer: q.answer, acceptedAnswers: q.also_accept, explanation: q.explanation })
      // A gap over an ordinary word ("awarded") tests English, not the topic: drop it.
      if (isOrdinaryAnswer(clean.answer)) continue
      if (!questions.some((x) => x.text.toLowerCase() === clean.text.toLowerCase())) questions.push(clean)
    } catch {
      // A malformed question is skipped; the rest still ship.
    }
    if (questions.length === QUESTIONS_PER_DAY) break
  }
  return { title: tidy(raw.title, 160), titleMl: tidy(raw.title_ml, 160), keyFacts, questions, source: 'ai' }
}
