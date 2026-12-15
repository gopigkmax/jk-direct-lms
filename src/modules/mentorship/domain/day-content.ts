/**
 * What the AI drafts from ALL of a day's handwritten notes: the topic, exactly 5 key facts and 20 multiple-choice
 * questions (4 options, one right). Two passes: a careful first draft, then a strict check of that draft against
 * the notes that fixes or replaces anything the notes do not say. The prompts, the answer shape and the cleanup
 * live here. Pure.
 */
import { z } from 'zod'
import { OPTIONS_PER_QUESTION, normalizeChoiceQuestion, shuffleOptions, type ChoiceQuestion } from './choice-question'

/** How many key facts and quick-check questions a day gets. */
export const KEY_FACTS_PER_DAY = 5
export const QUESTIONS_PER_DAY = 20

/** OpenAI strict mode: every field required, `.nullable()` for "not there". */
export const DayContentSchema = z.object({
  title: z.string().nullable(),
  title_ml: z.string().nullable(),
  key_facts: z.array(z.string()),
  questions: z.array(
    z.object({
      question: z.string(),
      options: z.array(z.string()),
      correct_option: z.number().int(),
      explanation: z.string(),
    }),
  ),
})
export type DayContentDraft = z.infer<typeof DayContentSchema>

const RULES = `Output rules:
- "title": the main topic of the notes as a short English topic name (under 80 characters), usually the heading on the first page. If it is in Malayalam, translate it and keep proper names.
- "title_ml": the heading exactly as written in Malayalam if the notes have one, otherwise null.
- "key_facts": EXACTLY ${KEY_FACTS_PER_DAY} must-remember facts. Each is one short, complete line (under 140 characters), written the way a PSC aspirant memorises it: names, dates, numbers, places, articles, firsts. Spread them across the whole of the notes, not just the first page.
- "questions": EXACTLY ${QUESTIONS_PER_DAY} multiple-choice questions in the Kerala PSC style, on the most exam-likely points, spread across the whole of the notes.
  - "question": one clear question (or an incomplete statement the options finish) that has exactly ONE right answer from the notes. Ask about the fact an exam would ask: a person, a year or date, a number, a place, the name of an award, office, book, scheme, law, organisation or event, or a subject term.
  - "options": EXACTLY ${OPTIONS_PER_QUESTION} short options, all different. One is the right answer, spelled as in the notes. The other three are believable wrong answers of the SAME kind (other names, other years, other places), ideally ones from the same topic, that are clearly wrong according to the notes.
  - Never use "All of the above", "None of the above", "Both A and B" or similar. The right option must not stand out by being longer, more detailed or worded differently from the rest.
  - "correct_option": the position of the right answer in "options", counting from 0 (0, 1, 2 or 3).
  - "explanation": one sentence from the notes that confirms the answer.
  - The right answer must NOT appear in the question itself. Each question tests a different fact. Do not reuse a key fact word for word as a question.
  - If the notes print their own multiple-choice questions (practice, model or previous PSC questions) with the answers, USE THOSE FIRST: copy them as printed, in order, with the printed right answer, up to ${QUESTIONS_PER_DAY}. Write questions of your own only to make up the number still missing, each on a point the printed ones do not ask. (Students are not shown the printed question pages.)
- Language: write in English. Keep Malayalam only for names the notes give only in Malayalam.
- Use ONLY what the notes say. Never invent or "correct" a fact, date or name from your own knowledge. If a page is unreadable, skip it. If nothing can be read, return empty lists and null titles.`

export const DAY_CONTENT_SYSTEM_PROMPT = `You are an expert Kerala PSC exam coach preparing one day of study from a teacher's handwritten notes (PDFs and/or photos, in English and/or Malayalam). The notes for the day may be split across several files: they are ONE topic.
Read EVERY page of EVERY file slowly and completely before writing anything. Then produce the day's content.
${RULES}`

export const DAY_CONTENT_CHECK_PROMPT = `You are the strict second reader for a Kerala PSC study day. You get the teacher's handwritten notes (every file and page for the day) and a DRAFT of the day's content that another reader wrote from them.
Read every page of the notes again, then check the draft item by item:
- Every key fact must be stated in the notes, with the exact same names, numbers and dates. Fix any detail that differs; replace any fact the notes do not support with one they do.
- Every question's marked option ("correct_option") must be exactly what the notes say, and it must be the ONLY right option: if a wrong option could also be argued right from the notes, replace it. Fix the question, the options or the marked answer, or replace the question with a better one from the notes.
- Questions copied from the notes' own printed multiple-choice questions stay as printed: check only that the marked answer is the printed one.
- Every question must test a FACT (name, year, number, place, award, office, book, scheme, subject term), and its three wrong options must be the same kind of thing as the right one. Remove any "All/None of the above".
- Make sure there are exactly ${KEY_FACTS_PER_DAY} key facts and ${QUESTIONS_PER_DAY} questions, each on a different point.
- If the notes print multiple-choice questions and the draft left some out while using questions of its own, put the printed ones back in place of those.
Return the corrected content in full (the same shape as the draft).
${RULES}`

export function draftCheckRequest(draft: DayContentDraft): string {
  return `Here is the draft to check against the notes:\n${JSON.stringify(draft, null, 2)}`
}

export interface DayContent {
  title: string | null
  titleMl: string | null
  keyFacts: string[]
  questions: ChoiceQuestion[]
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

/**
 * The model's draft → clean content. Invalid questions and repeats are dropped, never guessed at. The options of
 * each question are shuffled, so the right one is not always where the model tends to put it.
 */
export function normalizeDayContent(raw: DayContentDraft, random: () => number = Math.random): DayContent {
  const keyFacts: string[] = []
  for (const f of raw.key_facts) {
    const t = tidy(f, 200)
    if (t && !keyFacts.some((k) => k.toLowerCase() === t.toLowerCase())) keyFacts.push(t)
    if (keyFacts.length === KEY_FACTS_PER_DAY) break
  }
  const questions: ChoiceQuestion[] = []
  for (const q of raw.questions) {
    try {
      const clean = normalizeChoiceQuestion({ text: q.question, options: q.options, correctIndex: q.correct_option, explanation: q.explanation })
      // "All of the above" style options are not a fact: drop the question.
      if (clean.options.some((o) => /\b(all|none|both) of (the )?(above|these)\b|^both [a-d] and [a-d]$/i.test(o))) continue
      if (!questions.some((x) => x.text.toLowerCase() === clean.text.toLowerCase())) questions.push(shuffleOptions(clean, random))
    } catch {
      // A malformed question is skipped; the rest still ship.
    }
    if (questions.length === QUESTIONS_PER_DAY) break
  }
  return { title: tidy(raw.title, 160), titleMl: tidy(raw.title_ml, 160), keyFacts, questions, source: 'ai' }
}
