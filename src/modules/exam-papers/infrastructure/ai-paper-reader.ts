import 'server-only'
import { askForObject } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import { loadLlmFile } from '@/modules/mentorship/infrastructure/notes-files'
import type { PaperFileLoader, PaperReader } from '../application/ports'
import type { QuestionPaperReader } from '../application/question-paper'
import { ReadPaperSchema, readPaperSystemPrompt, readQuestionPaperSystemPrompt } from '../domain/paper-reading'

/** The AI copies a question paper's questions out of its file. Without OPENAI_API_KEY it throws AiNotConfiguredError (→ 503). */
export const aiPaperReader: PaperReader = {
  async read({ examName, year, file }, actorId) {
    const { data } = await askForObject(
      { llm, usage: aiUsageWriter },
      { feature: 'exam_paper_read', actorId },
      {
        schema: ReadPaperSchema,
        name: 'exam_paper',
        system: readPaperSystemPrompt(examName, year),
        user: 'Copy the questions from the attached paper.',
        files: [file],
      },
    )
    return data
  },
}

/** A paper's file, read the same way as subject notes. */
export const loadPaperFile: PaperFileLoader = async (paper) => {
  if (!paper.storageKey || !paper.contentType || !paper.filename) return null
  return loadLlmFile({ storageKey: paper.storageKey, contentType: paper.contentType, filename: paper.filename, bytes: paper.bytes ?? 0 })
}

/** The AI copies an uploaded paper's MCQs for one of the app's own exams (weekly exam, Smart Topics exam). */
export const aiQuestionPaperReader: QuestionPaperReader = {
  async read({ label, file }, actorId) {
    const { data } = await askForObject(
      { llm, usage: aiUsageWriter },
      { feature: 'question_paper_read', actorId },
      {
        schema: ReadPaperSchema,
        name: 'question_paper',
        system: readQuestionPaperSystemPrompt(label),
        user: 'Copy the questions from the attached paper.',
        files: [file],
      },
    )
    return data
  },
}
