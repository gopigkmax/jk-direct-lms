/**
 * Reading a question paper's PDF with AI — pure logic, ZERO I/O. The model copies the paper's
 * multiple-choice questions out as they are written; staff check the draft before publishing.
 */
import { z } from 'zod'
import { MAX_PAPER_QUESTIONS, normalizePaperQuestion } from './exam-papers'

/** OpenAI strict mode: every field required; nullable rather than optional. */
export const ReadPaperSchema = z.object({
  questions: z.array(
    z.object({
      text: z.string(),
      options: z.array(z.string()),
      correct_index: z.number().int().nullable(),
      explanation: z.string().nullable(),
    }),
  ),
})

export type ReadPaper = z.infer<typeof ReadPaperSchema>

export function readPaperSystemPrompt(examName: string, year: number): string {
  return `You are copying a Kerala PSC question paper ("${examName}", ${year}) into a quiz.
The paper is attached (a PDF or photos; English and/or Malayalam).
Copy EVERY multiple-choice question in the order printed, exactly as written: keep the original language and wording, fix only obvious line-break or spacing damage. Leave out the question numbers and the option letters (A/B/C/D).
Each question has its 4 options in printed order.
"correct_index" (0 to 3): the answer given in the paper's answer key if the attachment has one. If it has no key, give the answer you are certain of as an expert on Kerala PSC exams; if you are not certain, return null.
"explanation": one short sentence on why the answer is right, or null.
Skip anything that is not a 4-option multiple-choice question. If the attachment is unreadable or not a question paper, return an empty array. Never invent questions.`
}

export interface ReadQuestion {
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
}

const key = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * The model's copy → questions safe to save. Dropped (never repaired by guessing): anything
 * malformed, without a sure answer, or already on the paper (`existing` texts).
 */
export function normalizeReadQuestions(raw: ReadPaper, existing: string[] = [], room = MAX_PAPER_QUESTIONS): { questions: ReadQuestion[]; skipped: number } {
  const seen = new Set(existing.map(key))
  const out: ReadQuestion[] = []
  let skipped = 0
  for (const q of raw.questions) {
    if (out.length >= room) {
      skipped += 1
      continue
    }
    if (q.correct_index === null) {
      skipped += 1
      continue
    }
    let clean: ReadQuestion
    try {
      clean = normalizePaperQuestion({ text: q.text, options: q.options, correctIndex: q.correct_index, explanation: q.explanation })
    } catch {
      skipped += 1
      continue
    }
    const k = key(clean.text)
    if (!k || seen.has(k)) {
      skipped += 1
      continue
    }
    seen.add(k)
    out.push(clean)
  }
  return { questions: out, skipped }
}

/**
 * The same reading for a paper the director uploads for one of the app's own exams (a weekly exam, a
 * Smart Topics exam): copy its multiple-choice questions out so students can take them in the app.
 */
export function readQuestionPaperSystemPrompt(label: string): string {
  return `You are copying a question paper ("${label}") into an online multiple-choice exam for Kerala PSC aspirants.
The paper is attached (a PDF or photos; English and/or Malayalam; it may be handwritten).
Copy EVERY multiple-choice question in the order printed, exactly as written: keep the original language and wording, fix only obvious line-break or spacing damage. Leave out the question numbers and the option letters (A/B/C/D).
Each question has its 4 options in printed order.
"correct_index" (0 to 3): the answer marked on the paper or given in its answer key, if there is one. If not, give the answer you are certain of as an expert on Kerala PSC exams; if you are not certain, return null.
"explanation": one short sentence on why the answer is right, or null.
Skip anything that is not a 4-option multiple-choice question. If the attachment is unreadable or not a question paper, return an empty array. Never invent questions.`
}
