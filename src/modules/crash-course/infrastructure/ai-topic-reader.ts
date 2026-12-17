import 'server-only'
import { askForObject } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import { LlmIncompleteError } from '@/modules/ai/application/ports'
import type { LlmFile } from '@/modules/ai/domain/files'
import { pageImages } from '@/modules/exam-papers/infrastructure/ai-paper-reader'
import { QuestionPaperValidationError } from '@/modules/exam-papers/application/question-paper'
import { joinReadTopics, readInPieces, readTopicsSystemPrompt, ReadTopicsSchema, titleFromFile, type ReadTopic, type ReadTopics } from '../domain/reading'

/** Pages per AI call: a long file in one call comes back with only its last questions. */
const PAGES_PER_CALL = 5
const CALLS_AT_ONCE = 4

/**
 * The AI names the topics in an uploaded file and copies their questions. A PDF is read in groups of pages (as
 * images: Malayalam survives); the groups' answers are put together in page order. With no AI configured it
 * throws AiNotConfiguredError (→ 503).
 */
export async function readTopicsFromFile(source: LlmFile | { text: string } | null, filename: string, examName: string, actorId: string | null, existingTitles: string[] = []): Promise<{ topics: ReadTopic[]; skipped: number; unreadPages: number[] }> {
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
  const unreadPages: number[] = []
  if ('text' in source) {
    if (!source.text.trim()) throw new QuestionPaperValidationError('no text could be found in that file')
    try {
      parts.push(await ask({ files: [], text: source.text }))
    } catch (err) {
      if (!(err instanceof LlmIncompleteError)) throw err
      console.error('[crash-course] file could not be read', err)
      throw new QuestionPaperValidationError('the AI could not finish reading that file. Split it into smaller files and upload them one by one')
    }
  } else {
    const pages = await pageImages(source)
    const groups: LlmFile[][] = []
    for (let i = 0; i < pages.length; i += PAGES_PER_CALL) groups.push(pages.slice(i, i + PAGES_PER_CALL))
    const stoppedEarly = (err: unknown) => {
      if (!(err instanceof LlmIncompleteError)) return false
      console.error('[crash-course] reading stopped early, trying fewer pages:', err.message)
      return true
    }
    const read = (files: LlmFile[], g: number) => readInPieces(files, (some) => ask({ files: some }), stoppedEarly, g * PAGES_PER_CALL + 1)
    for (let i = 0; i < groups.length; i += CALLS_AT_ONCE) {
      for (const done of await Promise.all(groups.slice(i, i + CALLS_AT_ONCE).map((files, j) => read(files, i + j)))) {
        parts.push(...done.parts)
        unreadPages.push(...done.unread)
      }
    }
    if (parts.length === 0) throw new QuestionPaperValidationError('the AI could not read any page of that file. Try clear photos of the pages, or a Word copy')
  }
  const out = joinReadTopics(parts, titleFromFile(filename))
  if (out.topics.length === 0) {
    throw new QuestionPaperValidationError(
      out.skipped > 0 ? `no question could be used: ${out.skipped} had no sure answer` : 'no multiple-choice questions could be read from that file. Is it clear and upright?',
      out.skipped > 0,
    )
  }
  return { ...out, unreadPages }
}
