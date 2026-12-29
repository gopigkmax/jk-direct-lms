/**
 * The second language of the weekly exam and the monthly current affairs exam: questions go in as the paper has
 * them, and each is then put into both English and Malayalam. The vocabulary exam is never translated (its
 * questions ask about the language itself), nor is maths.
 */
import { completeMl, type MlText } from '@/modules/mentorship/domain/bilingual'
import type { Translated } from '@/modules/mentorship/domain/translation'
import type { ExamSubject } from '../domain/monthly-exam'
import type { SecondLanguage } from './ports'

export interface WaitingQuestion {
  exam: 'weekly' | 'monthly'
  id: string
  text: string
  options: string[]
  explanation: string | null
  mlNote: string | null
}

export interface ExamTranslationRepository {
  /** Questions with no Malayalam in exams that can still be sat: the weekly ones, and the monthly ones on `subjects`. */
  listWaiting(today: string, subjects: ExamSubject[]): Promise<WaitingQuestion[]>
  /** Does nothing when the question was changed or removed since it was sent. */
  save(sent: WaitingQuestion, data: SecondLanguage & Partial<Pick<WaitingQuestion, 'text' | 'options' | 'explanation'>>): Promise<void>
}

export interface ExamTranslator {
  translate(questions: { text: string; options: string[]; explanation: string | null }[], actorId: string | null): Promise<Translated[]>
}

/** The monthly exams shown in both languages. */
export const TRANSLATED_SUBJECTS: ExamSubject[] = ['current_affairs']

type Stored = { text: string; options: string[] } & Partial<SecondLanguage>

/** The Malayalam to show beside a question; none until all of it is there. */
export const mlOf = (q: Stored): MlText | undefined => completeMl(q, q) ?? undefined

/** Still to be translated. One the AI's safety filter refused would only be refused again. */
export const needsMalayalam = (q: Stored) => !mlOf(q) && !q.mlNote?.includes('safety filter')

/** Every wording of the questions held, so that a paper read again is recognised in either language. */
export const bothWordings = (questions: Stored[]): { text: string; options: string[] }[] => questions.flatMap((q) => [{ text: q.text, options: q.options }, ...(mlOf(q) ? [{ text: mlOf(q)!.text, options: mlOf(q)!.options }] : [])])

const BATCH = 8
const AT_ONCE = 3

/** Puts the next few questions into both languages. Call again while `translated` and `remaining` are both above 0. */
export async function translateExamQuestions(repo: ExamTranslationRepository, ai: ExamTranslator, actorId: string | null, today: string): Promise<{ translated: number; remaining: number }> {
  // Ones that failed before go last, so they cannot hold up the rest.
  const waiting = (await repo.listWaiting(today, TRANSLATED_SUBJECTS)).filter(needsMalayalam).sort((a, b) => Number(!!a.mlNote) - Number(!!b.mlNote))
  const batches = Array.from({ length: AT_ONCE }, (_, i) => waiting.slice(i * BATCH, (i + 1) * BATCH)).filter((b) => b.length > 0)
  const done = await Promise.allSettled(
    batches.map(async (batch) => {
      const out = await ai.translate(batch.map(({ text, options, explanation }) => ({ text, options, explanation })), actorId)
      let translated = 0
      for (const [i, q] of batch.entries()) {
        const t = out[i]
        if (t?.ml) translated += 1
        await repo.save(q, t?.ml ? { text: t.text, options: t.options, explanation: t.explanation, textMl: t.ml.text, optionsMl: t.ml.options, explanationMl: t.ml.explanation, mlNote: t.note } : { textMl: null, optionsMl: [], explanationMl: null, mlNote: t?.note ?? 'not translated: try again' })
      }
      return translated
    }),
  )
  const failed = done.find((d) => d.status === 'rejected')
  const translated = done.reduce((n, d) => n + (d.status === 'fulfilled' ? d.value : 0), 0)
  if (failed && translated === 0) throw failed.reason
  return { translated, remaining: waiting.length - translated }
}
