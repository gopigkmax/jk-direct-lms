/**
 * Kerala PSC's Final Answer Key — pure logic, ZERO I/O. The key is a table in the PDF's own text:
 * the question number, then the right option in each of the four question booklets (A–D, which hold
 * the same questions in different orders). "X" means PSC deleted the question. It is read by code,
 * never by the AI, so an answer is either what PSC printed or nothing at all.
 */

export const BOOKLETS = ['A', 'B', 'C', 'D'] as const
export type Booklet = (typeof BOOKLETS)[number]

/** The right option (0–3), or 'deleted'. */
export type KeyAnswer = number | 'deleted'

export interface AnswerKey {
  /** "85/26" — the question paper code the key is for, or null when the text does not say. */
  code: string | null
  /** True when the key says it is the Final one (a provisional key can still change). */
  final: boolean
  /** Question number → the answer in each booklet. */
  answers: Map<number, Record<Booklet, KeyAnswer>>
}

/** A paper code in one form: "090-26", "90/2026" and "090 / 26" are all "90/26". */
export function normalizePaperCode(text: string | null | undefined): string | null {
  const m = /(?<!\d)(\d{1,3})\s*[/-]\s*(?:20)?(\d{2})(?!\d)/.exec(text ?? '')
  return m ? `${Number(m[1])}/${m[2]}` : null
}

/** The medium a single-medium code ends with: "85-26 M" → "M". "103/26 (M/T/K)" names three: null. */
export function paperCodeMedium(text: string | null | undefined): 'M' | 'T' | 'K' | null {
  const m = /(?<!\d)\d{1,3}\s*[/-]\s*\d{2,4}\s*[/-]?\s*\(?\s*([MTK])\b(?!\s*\/)/.exec(text ?? '')
  return m ? (m[1] as 'M' | 'T' | 'K') : null
}

const answerOf = (letter: string): KeyAnswer => (letter === 'X' ? 'deleted' : BOOKLETS.indexOf(letter as Booklet))

/** The key's text → its table. Rows that are not "number + four letters" are ignored. */
export function parseAnswerKey(text: string): AnswerKey {
  const tokens = text.split(/\s+/).filter(Boolean)
  const answers: AnswerKey['answers'] = new Map()
  for (let i = 0; i + 4 < tokens.length; i++) {
    if (!/^\d{1,3}$/.test(tokens[i])) continue
    const row = tokens.slice(i + 1, i + 5)
    if (!row.every((t) => /^[ABCDX]$/.test(t))) continue
    const n = Number(tokens[i])
    if (n < 1) continue
    answers.set(n, { A: answerOf(row[0]), B: answerOf(row[1]), C: answerOf(row[2]), D: answerOf(row[3]) })
    i += 4
  }
  const codeLine = /Question\s+Paper\s+Code\s*:?\s*([^\n]*)/i.exec(text)
  return { code: normalizePaperCode(codeLine?.[1]), final: /final\s+answer\s+key/i.test(text), answers }
}
