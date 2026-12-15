import 'server-only'
import sharp from 'sharp'
import { normalizeFileType, type LlmFile } from '@/modules/ai/domain/files'
import { askForObject } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import { fetchObjectBytes, loadLlmFile } from '@/modules/mentorship/infrastructure/notes-files'
import type { KeyTextLoader, PaperFileLoader, PaperReader } from '../application/ports'
import type { QuestionPaperReader } from '../application/question-paper'
import { ReadPaperSchema, joinReadParts, readPaperSystemPrompt, readQuestionPaperSystemPrompt, type ReadPaper } from '../domain/paper-reading'

/** Pages per AI call: a whole 24-page paper in one call came back with only its last 20 questions. */
const PAGES_PER_CALL = 4
const CALLS_AT_ONCE = 3
/** Page image width: Malayalam vowel signs are lost on smaller ones. */
const PAGE_WIDTH = 2200
const MAX_PAGES = 60

/**
 * A PDF as page images. Never sent as a PDF: PSC sets Malayalam in a pre-Unicode font, and the model
 * copies that garbled text layer instead of reading the page.
 */
export async function pageImages(file: LlmFile): Promise<LlmFile[]> {
  if (normalizeFileType(file.contentType, file.fileName) !== 'application/pdf') return [{ ...file, detail: 'original' }]
  const m = await import('mupdf')
  const doc = m.Document.openDocument(file.bytes, 'application/pdf')
  const pages: LlmFile[] = []
  for (let i = 0; i < Math.min(doc.countPages(), MAX_PAGES); i++) {
    const page = doc.loadPage(i)
    const [x0, , x1] = page.getBounds()
    const scale = PAGE_WIDTH / Math.max(1, x1 - x0)
    const png = page.toPixmap(m.Matrix.scale(scale, scale), m.ColorSpace.DeviceRGB, false, true).asPNG()
    pages.push({ bytes: await sharp(Buffer.from(png)).jpeg({ quality: 88 }).toBuffer(), contentType: 'image/jpeg', fileName: `page-${i + 1}.jpg`, detail: 'original' })
  }
  return pages
}

/** The AI copies a question paper's questions out of its file. With no AI configured it throws AiNotConfiguredError (→ 503). */
export const aiPaperReader: PaperReader = {
  async read({ examName, year, file }, actorId) {
    const pages = await pageImages(file)
    const groups: LlmFile[][] = []
    for (let i = 0; i < pages.length; i += PAGES_PER_CALL) groups.push(pages.slice(i, i + PAGES_PER_CALL))
    const parts: ReadPaper[] = []
    for (let i = 0; i < groups.length; i += CALLS_AT_ONCE) {
      const answers = await Promise.all(
        groups.slice(i, i + CALLS_AT_ONCE).map((files) =>
          askForObject(
            { llm, usage: aiUsageWriter },
            { feature: 'exam_paper_read', actorId },
            {
              schema: ReadPaperSchema,
              name: 'exam_paper',
              system: readPaperSystemPrompt(examName, year),
              user: 'Copy the questions from these pages of the paper.',
              files,
              reasoningEffort: 'medium',
              timeoutMs: 400_000,
            },
          ),
        ),
      )
      parts.push(...answers.map((a) => a.data))
    }
    return joinReadParts(parts)
  },
}

/** The text inside a PDF (the answer key's table). Null when it is not a readable PDF. */
export async function pdfText(bytes: Uint8Array): Promise<string> {
  const m = await import('mupdf')
  const doc = m.Document.openDocument(bytes, 'application/pdf')
  const pages: string[] = []
  for (let i = 0; i < doc.countPages(); i++) pages.push(doc.loadPage(i).toStructuredText('preserve-whitespace').asText())
  return pages.join('\n')
}

export const loadKeyText: KeyTextLoader = async (key) => {
  const bytes = await fetchObjectBytes(key)
  if (!bytes) return null
  try {
    return await pdfText(bytes)
  } catch {
    return null
  }
}

/** A paper's file, read the same way as subject notes. */
export const loadPaperFile: PaperFileLoader = async (paper) => {
  if (!paper.storageKey || !paper.contentType || !paper.filename) return null
  return loadLlmFile({ storageKey: paper.storageKey, contentType: paper.contentType, filename: paper.filename, bytes: paper.bytes ?? 0 })
}

/** The AI copies an uploaded paper's MCQs for one of the app's own exams (weekly exam, Smart Topics exam). */
export const aiQuestionPaperReader: QuestionPaperReader = {
  async read({ label, file, text }, actorId) {
    const { data } = await askForObject(
      { llm, usage: aiUsageWriter },
      { feature: 'question_paper_read', actorId },
      {
        schema: ReadPaperSchema,
        name: 'question_paper',
        system: readQuestionPaperSystemPrompt(label),
        // A Word / Excel / CSV file arrives as its text (the paper is then below, not attached).
        user: text ? `Copy the questions from this paper. Its text was taken from a document or spreadsheet, so a question and its options may be split across cells or lines:

${text}` : 'Copy the questions from the attached paper.',
        files: file ? [file] : [],
      },
    )
    return data
  },
}
