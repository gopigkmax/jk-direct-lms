import 'server-only'
import { askForObject } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import { LlmContentFilterError, LlmIncompleteError } from '@/modules/ai/application/ports'
import type { LlmFile } from '@/modules/ai/domain/files'
import { pageImages, pageTexts } from '@/modules/exam-papers/infrastructure/ai-paper-reader'
import { QuestionPaperValidationError } from '@/modules/exam-papers/application/question-paper'
import { printedKey, printedQuestions, type PrintedQuestion } from '@/modules/exam-papers/domain/printed-questions'
import { joinReadTopics, readInPieces, readTopicsSystemPrompt, ReadTopicsSchema, titleFromFile, type ReadTopic, type ReadTopics } from '../domain/reading'

/** Questions copied without the AI, in the shape it answers in. Only the file's own key marks an answer. */
const copied = (questions: PrintedQuestion[]): ReadTopics => ({
  topics: [{ title: null, questions: questions.map((q) => ({ text: q.text, options: q.options, correct_index: q.correct_index, answer_printed: q.correct_index !== null, explanation: null })) }],
})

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
  // Pages are read in groups, and the key is usually on the last one: every group is told it.
  const texts = 'text' in source ? [] : await pageTexts(source)
  const key = [...printedKey(texts)]
  const keyNote = key.length ? `This file's answer key, by printed question number (it is the answer to use, and counts as printed): ${key.sort((a, b) => a[0] - b[0]).map(([n, i]) => `${n}-${'ABCD'[i]}`).join(' ')}\n\n` : ''
  const ask = (input: { files: LlmFile[]; text?: string }) =>
    askForObject(
      { llm, usage: aiUsageWriter },
      { feature: 'question_paper_read', actorId },
      {
        schema: ReadTopicsSchema,
        name: 'crash_course_topics',
        system: readTopicsSystemPrompt(examName, existingTitles),
        user: keyNote + (input.text ? `Read the topics and questions in this text. It was taken from a document or spreadsheet, so a question and its options may be split across cells or lines:\n\n${input.text}` : 'Read the topics and questions in the attached pages.'),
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
      // The filter blocked it: the text is already here, so copy the questions from it directly.
      const own = err instanceof LlmContentFilterError ? printedQuestions([source.text], 1) : null
      if (!own?.complete) throw new QuestionPaperValidationError('the AI could not finish reading that file. Split it into smaller files and upload them one by one')
      parts.push(copied(own.questions))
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
    // A page the AI will not read is copied from the PDF's own text; a page copied only partly is still named.
    const partly: number[] = []
    const fromText = (page: number) => {
      const own = printedQuestions(texts, page)
      if (own.questions.length === 0) return own.complete ? copied([]) : null
      if (!own.complete) partly.push(page)
      return copied(own.questions)
    }
    const read = (files: LlmFile[], g: number) => readInPieces(files, (some) => ask({ files: some }), stoppedEarly, g * PAGES_PER_CALL + 1, fromText)
    for (let i = 0; i < groups.length; i += CALLS_AT_ONCE) {
      for (const done of await Promise.all(groups.slice(i, i + CALLS_AT_ONCE).map((files, j) => read(files, i + j)))) {
        parts.push(...done.parts)
        unreadPages.push(...done.unread)
      }
    }
    unreadPages.push(...partly)
    unreadPages.sort((a, b) => a - b)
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
