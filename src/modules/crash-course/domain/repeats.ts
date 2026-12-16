/**
 * The same question twice in one topic (read again, or uploaded once in English and once in Malayalam) —
 * pure logic, ZERO I/O. The AI only says which pairs match; what is kept is decided here.
 */
import { z } from 'zod'
import { completeMl, hasMalayalamScript, translationProblems } from '@/modules/mentorship/domain/bilingual'

export const RepeatsSchema = z.object({ repeats: z.array(z.object({ n: z.number().int(), same_as: z.number().int(), same_option_order: z.boolean() })) })
export type Repeat = z.infer<typeof RepeatsSchema>['repeats'][number]

export const REPEATS_PROMPT = `You are given the numbered multiple-choice questions of one study topic. Some may be in English and some in Malayalam, and the same question may appear more than once: reworded slightly, or once in each language.
List every question that asks the SAME thing with the SAME answer as an EARLIER one. "n" is the later question, "same_as" the earliest one it repeats. "same_option_order" is true only when the options mean the same things in exactly the same order.
Questions that are only about the same subject are NOT repeats (a different year, article number, person, or a negated wording makes a different question). When unsure, leave it out.`

export function repeatsRequest(questions: { text: string; options: string[] }[]): string {
  return JSON.stringify(questions.map((q, i) => ({ n: i + 1, text: q.text, options: q.options })))
}

interface Sided {
  id: string
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
}

export interface MergedSides {
  text: string
  options: string[]
  explanation: string | null
  textMl: string
  optionsMl: string[]
  explanationMl: string | null
}

export interface MergePlan {
  remove: string[]
  /** A kept question that gets its other language from the printed paper instead of a translation. */
  pair: { id: string; sides: MergedSides }[]
}

const numbers = (s: string) => (s.replace(/(\d),(?=\d)/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).sort().join(' ')

/** Which questions go and which get the other language. The first one of a set is the one kept. */
export function planMerge(questions: Sided[], repeats: Repeat[]): MergePlan {
  const remove = new Set<string>()
  const pair = new Map<string, MergedSides>()
  for (const r of [...repeats].sort((a, b) => a.n - b.n)) {
    const later = questions[r.n - 1]
    const first = questions[r.same_as - 1]
    if (!later || !first || r.same_as >= r.n || remove.has(later.id) || remove.has(first.id)) continue
    if (later.options.length !== first.options.length) continue
    // Whatever the model says, different numbers mean a different question.
    if (numbers(later.text) !== numbers(first.text)) continue
    // In the same order the right answer must be the same one; if not, both stay for the director to see.
    if (r.same_option_order && later.correctIndex !== first.correctIndex) continue
    remove.add(later.id)

    const firstMl = hasMalayalamScript(first.text)
    if (!r.same_option_order || firstMl === hasMalayalamScript(later.text) || pair.has(first.id)) continue
    const english = firstMl ? later : first
    const malayalam = firstMl ? first : later
    const ml = completeMl(english, { textMl: malayalam.text, optionsMl: malayalam.options, explanationMl: malayalam.explanation })
    if (!ml || translationProblems(english, ml).length > 0) continue
    pair.set(first.id, { text: english.text, options: english.options, explanation: english.explanation, textMl: ml.text, optionsMl: ml.options, explanationMl: ml.explanation })
  }
  return { remove: [...remove], pair: [...pair].map(([id, sides]) => ({ id, sides })) }
}
