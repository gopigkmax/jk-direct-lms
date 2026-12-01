import 'server-only'
import { askForObject } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import { loadLlmFile } from '@/modules/mentorship/infrastructure/notes-files'
import type { NoteFileLoader, QuizGenerator } from '../application/ports'
import { GeneratedQuizSchema, normalizeGeneratedQuestions, quizSystemPrompt, quizUserPrompt } from '../domain/quiz-generation'

/** The AI writes quiz questions from a note. Without OPENAI_API_KEY it throws AiNotConfiguredError (→ 503). */
export const aiQuizGenerator: QuizGenerator = {
  async generate({ subjectName, noteTitle, body, file, request, avoid }, actorId) {
    const { data } = await askForObject(
      { llm, usage: aiUsageWriter },
      { feature: 'subject_quiz_generate', actorId },
      {
        schema: GeneratedQuizSchema,
        name: 'subject_quiz',
        system: quizSystemPrompt(subjectName, request),
        user: quizUserPrompt({ noteTitle, body, avoid }),
        files: file ? [file] : undefined,
      },
    )
    return normalizeGeneratedQuestions(data, request.count, avoid)
  },
}

/** A subject note's file, read the same way as Smart Topics notes. */
export const loadNoteFile: NoteFileLoader = async (note) => {
  if (!note.storageKey || !note.contentType || !note.filename) return null
  return loadLlmFile({ storageKey: note.storageKey, contentType: note.contentType, filename: note.filename, bytes: note.bytes ?? 0 })
}
