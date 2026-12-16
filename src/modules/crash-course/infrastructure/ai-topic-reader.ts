import 'server-only'
import { askForObject } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import type { LlmFile } from '@/modules/ai/domain/files'
import { pageImages } from '@/modules/exam-papers/infrastructure/ai-paper-reader'
import { QuestionPaperValidationError } from '@/modules/exam-papers/application/question-paper'
import { joinReadTopics, readTopicsSystemPrompt, ReadTopicsSchema, titleFromFile, type ReadTopic, type ReadTopics } from '../domain/reading'

/** Pages per AI call: a long file in one call comes back with only its last questions. */
const PAGES_PER_CALL = 5
const CALLS_AT_ONCE = 4

/**
 * The AI names the topics in an uploaded file and copies their questions. A PDF is read in groups of pages (as
 * images: Malayalam survives); the groups' answers are put together in page order. With no AI configured it
 * throws AiNotConfiguredError (→ 503).
 */
export async function readTopicsFromFile(source: LlmFile | { text: string } | null, filename: string, examName: string, actorId: string | null, existingTitles: string[] = []): Promise<{ topics: ReadTopic[]; skipped: number }> {
  if (!source) throw new QuestionPaperValidationError('that file could not be opened for reading (use a PDF, photo, Word, Excel or CSV file)')
  const ask = (input: { files: LlmFile[]; text?: string }) =>
    askForObject(
      { llm, usage: aiUsageWriter },
      { feature: 'question_paper_read', actorId },
      {
        schema: ReadTopicsSchema,
        name: 'crash_course_topics',
        system: readTopicsSystemPrompt(examName, existingTitles),
        user: input.text ? `Read the topics and questions in this text. It was taken from a document or spreadsheet, so a question and its options may be split across cells or lines:\n\n${input.text}` : 'Read the topics and questions in the attached pages.',
        files: input.files,
        reasoningEffort: 'medium',
        timeoutMs: 400_000,
      },
    ).then((a) => a.data)

  const parts: ReadTopics[] = []
  if ('text' in source) {
    if (!source.text.trim()) throw new QuestionPaperValidationError('no text could be found in that file')
    parts.push(await ask({ files: [], text: source.text }))
  } else {
    const pages = await pageImages(source)
    const groups: LlmFile[][] = []
    for (let i = 0; i < pages.length; i += PAGES_PER_CALL) groups.push(pages.slice(i, i + PAGES_PER_CALL))
    for (let i = 0; i < groups.length; i += CALLS_AT_ONCE) parts.push(...(await Promise.all(groups.slice(i, i + CALLS_AT_ONCE).map((files) => ask({ files })))))
  }
  const out = joinReadTopics(parts, titleFromFile(filename))
  if (out.topics.length === 0) {
    throw new QuestionPaperValidationError(
      out.skipped > 0 ? `no question could be used: ${out.skipped} had no sure answer` : 'no multiple-choice questions could be read from that file. Is it clear and upright?',
      out.skipped > 0,
    )
  }
  return out
}
