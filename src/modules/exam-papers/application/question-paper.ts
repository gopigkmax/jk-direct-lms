/**
 * Reading an uploaded question paper into MCQs for one of the app's own exams (the weekly exam on
 * Tasks, the Smart Topics exams). The exam's own module decides where the questions go; this only turns
 * a file into clean questions. Questions without a sure answer, malformed ones and repeats are skipped.
 */
import type { LlmFile } from '@/modules/ai/domain/files'
import { normalizeReadQuestions, type ReadPaper, type ReadQuestion } from '../domain/paper-reading'

export interface QuestionPaperReader {
  read(input: { label: string; file: LlmFile }, actorId: string | null): Promise<ReadPaper>
}

export class QuestionPaperValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'QuestionPaperValidationError'
  }
}

export async function readQuestionPaper(
  reader: QuestionPaperReader,
  file: LlmFile | null,
  target: { label: string; existingTexts: string[]; room: number },
  actorId: string | null,
): Promise<{ questions: ReadQuestion[]; skipped: number }> {
  if (!file) throw new QuestionPaperValidationError('the paper could not be opened for reading (use a PDF, JPG or PNG)')
  if (target.room <= 0) throw new QuestionPaperValidationError('this exam already has as many questions as it can hold')
  const raw = await reader.read({ label: target.label, file }, actorId)
  const out = normalizeReadQuestions(raw, target.existingTexts, target.room)
  if (out.questions.length === 0) {
    throw new QuestionPaperValidationError(
      out.skipped > 0
        ? `no question could be used: ${out.skipped} had no sure answer or were already in the exam`
        : 'no multiple-choice questions could be read from this paper. Is it clear and upright?',
    )
  }
  return out
}
