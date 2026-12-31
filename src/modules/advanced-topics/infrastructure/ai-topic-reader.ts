import 'server-only'
import { askForObject } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import type { LlmFile } from '@/modules/ai/domain/files'
import { pageImages, pageTexts } from '@/modules/exam-papers/infrastructure/ai-paper-reader'
import { readAllPages } from '@/modules/exam-papers/infrastructure/read-pages'
import { QuestionPaperValidationError, lostQuestions } from '@/modules/exam-papers/application/question-paper'
import { textPieces, type PrintedQuestion } from '@/modules/exam-papers/domain/printed-questions'
import type { LeftOut } from '@/modules/exam-papers/domain/paper-reading'
import { joinReadTopics, readTopicsSystemPrompt, ReadTopicsSchema, titleFromFile, type ReadTopic, type ReadTopics } from '../domain/reading'

type Part = { title: string | null; questions: ReadTopics['topics'][number]['questions'] }

/** Questions copied without the AI, in the shape it answers in. Only the file's own key marks an answer. */
const copied = (questions: PrintedQuestion[]): Part => ({ title: null, questions: questions.map((q) => ({ ...q, answer_printed: q.correct_index !== null })) })

/**
 * The AI names the topic of an uploaded file and copies its questions, a few pages at a time (a PDF as images:
 * Malayalam survives). `leftOut` names every question that is known to be missing. With no AI configured it throws
 * AiNotConfiguredError (→ 503).
 */
export async function readTopicsFromFile(source: LlmFile | { text: string } | null, filename: string, actorId: string | null, existingTitles: string[] = []): Promise<{ topics: ReadTopic[]; skipped: number; leftOut: LeftOut[] }> {
  if (!source) throw new QuestionPaperValidationError('that file could not be opened for reading (use a PDF, photo, Word, Excel or CSV file)')
  const pages = 'text' in source ? textPieces(source.text) : await pageImages(source)
  if (pages.length === 0) throw new QuestionPaperValidationError('no text could be found in that file')
  const texts = 'text' in source ? (pages as string[]) : await pageTexts(source)
  const read = await readAllPages<Part>(
    pages,
    texts,
    (user, files) =>
      askForObject(
        { llm, usage: aiUsageWriter },
        { feature: 'question_paper_read', actorId },
        { schema: ReadTopicsSchema, name: 'advanced_topics', system: readTopicsSystemPrompt(existingTitles), user, files, reasoningEffort: 'medium', timeoutMs: 400_000 },
      ).then(({ data }) => ({ title: data.topics.map((t) => t.title).find(Boolean) ?? null, questions: data.topics.flatMap((t) => t.questions) })),
    copied,
  )
  if (read.questions.length === 0 && read.unread.length > 0) throw new QuestionPaperValidationError('the AI could not read any page of that file. Try clear photos of the pages, or a Word copy')
  const title = read.parts.map((p) => p.title).find(Boolean) ?? null
  const out = joinReadTopics([{ topics: [{ title, questions: read.questions }] }], titleFromFile(filename))
  if (out.topics.length === 0) throw new QuestionPaperValidationError('no multiple-choice questions could be read from that file. Is it clear and upright?')
  return { ...out, leftOut: [...out.leftOut, ...lostQuestions(read)] }
}
