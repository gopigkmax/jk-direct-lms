/**
 * Reading an uploaded question paper into MCQs for one of the app's own exams (the weekly exam on
 * Tasks, the Smart Topics exams). The exam's own module decides where the questions go; this only turns
 * a file into clean questions. Questions without a sure answer, malformed ones and repeats are skipped.
 */
import type { LlmFile } from '@/modules/ai/domain/files'
import { normalizeReadQuestions, type LeftOut, type ReadPaper, type ReadQuestion } from '../domain/paper-reading'

/** What a paper is read from: the file itself (PDF, photo), or the text taken out of a Word / Excel / CSV file. */
export type PaperSource = LlmFile | { text: string }

export interface QuestionPaperReader {
  read(input: { label: string; file?: LlmFile; text?: string }, actorId: string | null): Promise<ReadPaper & { /** Printed numbers that could not be read at all. */ notRead?: number[]; /** Pages that could not be read, or only partly. */ unread?: number[] }>
}

export class QuestionPaperValidationError extends Error {
  constructor(
    message: string,
    /** Questions were read, but every one was skipped (no sure answer, or already there). */
    readonly allSkipped = false,
  ) {
    super(message)
    this.name = 'QuestionPaperValidationError'
  }
}

/** What the reader knows it could not read, for the person to add by hand. */
export const lostQuestions = (raw: { notRead?: number[]; unread?: number[] }): LeftOut[] => [
  ...(raw.notRead ?? []).map((number) => ({ number, text: '', reason: 'not_read' as const })),
  ...(raw.unread ?? []).map((page) => ({ number: null, text: `Page ${page}`, reason: 'page_unread' as const })),
]

export async function readQuestionPaper(
  reader: QuestionPaperReader,
  source: PaperSource | null,
  /** `existing`: what the exam or bank already holds. `keepOpen`: staff complete unfinished questions on screen before saving. */
  target: { label: string; existing: { text: string; options: string[] }[]; room: number; keepOpen?: boolean },
  actorId: string | null,
): Promise<{ questions: ReadQuestion[]; skipped: number; leftOut: LeftOut[] }> {
  if (!source) throw new QuestionPaperValidationError('the paper could not be opened for reading (use a PDF, photo, Word, Excel or CSV file)')
  if ('text' in source && !source.text.trim()) throw new QuestionPaperValidationError('no text could be found in that file')
  if (target.room <= 0) throw new QuestionPaperValidationError('this exam already has as many questions as it can hold')
  const raw = await reader.read('text' in source ? { label: target.label, text: source.text } : { label: target.label, file: source }, actorId)
  const read = normalizeReadQuestions(raw, { existingQuestions: target.existing, room: target.room, keepOpen: target.keepOpen })
  const leftOut: LeftOut[] = [...read.leftOut, ...lostQuestions(raw)]
  const out = { skipped: leftOut.length, leftOut, questions: read.questions.map(({ text, options, correctIndex, explanation }) => ({ text, options, correctIndex, explanation })) }
  if (out.questions.length === 0) {
    throw new QuestionPaperValidationError(
      out.skipped > 0
        ? `no question could be used: ${out.skipped} had no sure answer or were already in the exam`
        : 'no multiple-choice questions could be read from this paper. Is it clear and upright?',
      out.skipped > 0,
    )
  }
  return out
}
