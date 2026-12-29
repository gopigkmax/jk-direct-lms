/**
 * What the AI is asked when it puts questions into two languages, checks that work, and sorts a mixed paper
 * into the programme's topics. Prompts, answer shapes and the cleanup. Pure.
 */
import { z } from 'zod'
import { completeMl, hasMalayalamScript, translationProblems, type MlText } from './bilingual'

export interface QuestionToTranslate {
  text: string
  options: string[]
  explanation: string | null
}

const Side = z.object({ text: z.string(), options: z.array(z.string()), explanation: z.string().nullable() })
export const TranslationSchema = z.object({ items: z.array(z.object({ n: z.number().int(), english: Side, malayalam: Side })) })
export const TranslationCheckSchema = z.object({
  items: z.array(z.object({ n: z.number().int(), english: Side, malayalam: Side, doubt: z.string().nullable() })),
})
export type Translation = z.infer<typeof TranslationSchema>
export type TranslationCheck = z.infer<typeof TranslationCheckSchema>

const RULES = `Rules, all of them strict:
- Same question, same meaning. Add nothing, drop nothing, do not simplify, do not give a hint to the answer.
- Exactly the same number of options, in EXACTLY the same order. Never reorder, merge or "improve" an option.
- Every number, year, date, article number, amount and unit stays as the same digits (1924 stays 1924).
- Names of people, places, books, organisations, awards and schemes: use the standard Malayalam spelling used in Kerala textbooks and Kerala PSC papers. Do not translate the meaning of a proper name.
- Use the usual Kerala PSC Malayalam term for constitutional, historical, scientific and administrative words. Where Malayalam papers normally keep an English abbreviation (ISRO, UNESCO, GST), keep it.
- Natural, grammatical, formal Malayalam as printed in a PSC question paper, not a word-for-word rendering.
- A question that tests a language itself (synonym, antonym, spelling, grammar, idiom, one word for, a word's meaning, or translating a word): translate only the instruction. Copy the word, phrase or sentence being tested, and every option, unchanged from the source into both versions, because translating them would give the answer away or make the question wrong.
- A blank ("_____") stays a blank. "Which of the following is NOT ..." keeps its negation.`

export const TRANSLATE_PROMPT = `You are a professional English and Malayalam translator for Kerala PSC question papers.
For each numbered multiple-choice question return BOTH an "english" and a "malayalam" version. The source may be in English or in Malayalam: copy the source side exactly as given and translate the other side from it. "explanation" is null when the source has none.
${RULES}`

export const TRANSLATE_CHECK_PROMPT = `You are the strict second reader of translated Kerala PSC questions. Each item has the SOURCE question and a translation into the other language.
Compare them line by line: meaning, negations, names and their spelling, every number, the order of the options, and whether the Malayalam reads naturally. Fix every fault in the translation; never change the source side.
Return every item in full with the corrected text. "doubt" is null when you are sure it is right; otherwise one short English line saying exactly what a person should look at (for example a name with more than one accepted spelling). Also raise a doubt if the source question is garbled or cannot be answered as written. Do not judge whether its facts are true or current: they come from the teacher's notes, which may be newer than what you know.
${RULES}`

export function translateRequest(questions: QuestionToTranslate[]): string {
  return JSON.stringify(questions.map((q, i) => ({ n: i + 1, source_language: isMalayalam(q) ? 'malayalam' : 'english', text: q.text, options: q.options, explanation: q.explanation })))
}

export function checkRequest(questions: QuestionToTranslate[], draft: Translation): string {
  const byN = new Map(draft.items.map((d) => [d.n, d]))
  return JSON.stringify(
    questions.map((q, i) => {
      const d = byN.get(i + 1)
      const source = isMalayalam(q) ? 'malayalam' : 'english'
      return { n: i + 1, source_language: source, source: { text: q.text, options: q.options, explanation: q.explanation }, translation: d ? (source === 'english' ? d.malayalam : d.english) : null }
    }),
  )
}

const isMalayalam = (q: { text: string; options: string[] }) => hasMalayalamScript(q.text)

/** One question in both languages. `ml` is null if the translation did not come back whole. */
export interface Translated {
  text: string
  options: string[]
  explanation: string | null
  ml: MlText | null
  note: string | null
}

/**
 * The checked answer → what to save. The SOURCE side is always taken from the question as we hold it, never
 * from the model. Anything incomplete stays untranslated; anything doubtful carries a note for staff.
 */
export function readTranslation(questions: QuestionToTranslate[], checked: TranslationCheck): Translated[] {
  const byN = new Map(checked.items.map((c) => [c.n, c]))
  return questions.map((q, i) => {
    const untranslated = { text: q.text, options: q.options, explanation: q.explanation, ml: null, note: 'not translated: try again' }
    const item = byN.get(i + 1)
    if (!item) return untranslated
    const fromMl = isMalayalam(q)
    const english = fromMl ? item.english : q
    if (!english.text.trim() || english.options.length !== q.options.length || english.options.some((o) => !o.trim())) return untranslated
    const ml = fromMl ? q : item.malayalam
    const full = completeMl(english, { textMl: ml.text, optionsMl: ml.options, explanationMl: ml.explanation })
    if (!full) return untranslated
    const problems = [...translationProblems(english, full), ...(item.doubt?.trim() ? [item.doubt.trim()] : [])]
    return { text: english.text, options: english.options, explanation: english.explanation ?? null, ml: full, note: problems.join('; ').slice(0, 500) || null }
  })
}

// ── sorting a mixed paper into topics ───────────────────────────────────────

export interface TopicForSorting {
  dayNumber: number
  title: string
  titleMl: string | null
  keyFacts: string[]
}

export const SortSchema = z.object({ items: z.array(z.object({ n: z.number().int(), day: z.number().int().nullable() })) })
export type Sort = z.infer<typeof SortSchema>

export const SORT_PROMPT = `You sort Kerala PSC multiple-choice questions into study topics. You get a list of topics (each with its day number, name and key facts) and numbered questions in English or Malayalam.
For each question give the day number of the ONE topic it belongs to: the topic whose subject a student would study to answer it. If it fits none of the topics clearly, return null. Never guess, and never use a day number that is not in the list.`

export function sortRequest(topics: TopicForSorting[], questions: { text: string; options: string[] }[]): string {
  return JSON.stringify({
    topics: topics.map((t) => ({ day: t.dayNumber, name: t.title, name_malayalam: t.titleMl, facts: t.keyFacts })),
    questions: questions.map((q, i) => ({ n: i + 1, text: q.text, options: q.options })),
  })
}

/** The day for each question, in order; null where the model named none, or one that does not exist. */
export function readSort(count: number, topics: TopicForSorting[], sort: Sort): (number | null)[] {
  const real = new Set(topics.map((t) => t.dayNumber))
  const byN = new Map(sort.items.map((s) => [s.n, s.day]))
  return Array.from({ length: count }, (_, i) => {
    const day = byN.get(i + 1) ?? null
    return day !== null && real.has(day) ? day : null
  })
}
