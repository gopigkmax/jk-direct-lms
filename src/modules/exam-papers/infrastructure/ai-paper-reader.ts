import 'server-only'
import sharp from 'sharp'
import { normalizeFileType, type LlmFile } from '@/modules/ai/domain/files'
import { QuestionPaperValidationError } from '../application/question-paper'
import { keyLines, printedKey, textPieces, type PrintedQuestion } from '../domain/printed-questions'
import { askForObject } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import { fetchObjectBytes, loadLlmFile } from '@/modules/mentorship/infrastructure/notes-files'
import type { KeyTextLoader, PaperFileLoader, PaperReader } from '../application/ports'
import type { QuestionPaperReader } from '../application/question-paper'
import { ReadPaperSchema, joinReadParts, readPaperSystemPrompt, readQuestionPaperSystemPrompt, type ReadPaper } from '../domain/paper-reading'
import { readAllPages } from './read-pages'

/** Page image width: Malayalam vowel signs are lost on smaller ones. */
const PAGE_WIDTH = 2200
const MAX_PAGES = 60

/**
 * A PDF as page images. Never sent as a PDF: PSC sets Malayalam in a pre-Unicode font, and the model
 * copies that garbled text layer instead of reading the page. A table of answers is painted over: the AI's filter
 * refuses the whole page for it, and the answers are matched from the text anyway (readAllPages).
 */
export async function pageImages(file: LlmFile): Promise<LlmFile[]> {
  if (normalizeFileType(file.contentType, file.fileName) !== 'application/pdf') return [{ ...file, detail: 'original' }]
  const m = await import('mupdf')
  const doc = m.Document.openDocument(file.bytes, 'application/pdf')
  const count = doc.countPages()
  // Never read in part: the questions after the last page read would go missing.
  if (count > MAX_PAGES) throw new QuestionPaperValidationError(`that PDF has ${count} pages, and up to ${MAX_PAGES} can be read at once. Split it into smaller files and upload them one by one`)
  const pages: LlmFile[] = []
  const hideKey = printedKey(await pageTexts(file)).size > 0
  for (let i = 0; i < count; i++) {
    const page = doc.loadPage(i)
    const [x0, y0, x1] = page.getBounds()
    const scale = PAGE_WIDTH / Math.max(1, x1 - x0)
    const png = page.toPixmap(m.Matrix.scale(scale, scale), m.ColorSpace.DeviceRGB, false, true).asPNG()
    const image = sharp(Buffer.from(png))
    const cover = hideKey ? answerBoxes(page.toStructuredText('preserve-whitespace').asJSON()).map((b) => ({ input: { create: { width: Math.ceil(b.w * scale) + 4, height: Math.ceil(b.h * scale) + 4, channels: 3 as const, background: '#fff' } }, left: Math.max(0, Math.floor((b.x - x0) * scale) - 2), top: Math.max(0, Math.floor((b.y - y0) * scale) - 2) })) : []
    pages.push({ bytes: await (cover.length ? image.composite(cover) : image).jpeg({ quality: 88 }).toBuffer(), contentType: 'image/jpeg', fileName: `page-${i + 1}.jpg`, detail: 'original' })
  }
  return pages
}

type Box = { x: number; y: number; w: number; h: number }

/** Where a page's table of answers is printed, from mupdf's structured text. */
function answerBoxes(json: string): Box[] {
  const { blocks } = JSON.parse(json) as { blocks: { lines?: { text: string; bbox: Box }[] }[] }
  const all = blocks.flatMap((b) => b.lines ?? []).filter((l) => l.text.trim())
  const hide = keyLines(all.map((l) => l.text))
  return all.filter((l, i) => hide.has(i) && l.bbox.w > 0 && l.bbox.h > 0).map((l) => l.bbox)
}

/** Each page's own text. Empty for a photo or a scan. */
export async function pageTexts(file: LlmFile): Promise<string[]> {
  if (normalizeFileType(file.contentType, file.fileName) !== 'application/pdf') return []
  const m = await import('mupdf')
  const doc = m.Document.openDocument(file.bytes, 'application/pdf')
  return Array.from({ length: Math.min(doc.countPages(), MAX_PAGES) }, (_, i) => doc.loadPage(i).toStructuredText('preserve-whitespace').asText())
}

const printedPart = (questions: PrintedQuestion[]): ReadPaper => ({ questions, duration_minutes: null, paper_code: null, booklet_code: null })

const blocked = (pages: number[]) => new QuestionPaperValidationError(`the AI could not read page ${pages.join(', ')}. Add the questions there by hand, or upload a paper without ${pages.length > 1 ? 'those pages' : 'that page'}`)

/** The AI copies a question paper's questions out of its file. With no AI configured it throws AiNotConfiguredError (→ 503). */
export const aiPaperReader: PaperReader = {
  async read({ examName, year, file }, actorId) {
    const read = await readAllPages<ReadPaper>(
      await pageImages(file),
      await pageTexts(file),
      (user, files) =>
        askForObject(
          { llm, usage: aiUsageWriter },
          { feature: 'exam_paper_read', actorId },
          { schema: ReadPaperSchema, name: 'exam_paper', system: readPaperSystemPrompt(examName, year), user, files, reasoningEffort: 'medium', timeoutMs: 400_000 },
        ).then((a) => a.data),
      printedPart,
    )
    // Staff publish this as a whole paper, so a missing page is said, never dropped quietly.
    if (read.unread.length > 0) throw blocked(read.unread)
    return { ...joinReadParts(read.parts), questions: read.questions, notRead: read.notRead }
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
    // A Word / Excel / CSV file arrives as its text.
    const pages = file ? await pageImages(file) : textPieces(text ?? '')
    const texts = file ? await pageTexts(file) : (pages as string[])
    const read = await readAllPages<ReadPaper>(
      pages,
      texts,
      (user, files) =>
        askForObject(
          { llm, usage: aiUsageWriter },
          { feature: 'question_paper_read', actorId },
          { schema: ReadPaperSchema, name: 'question_paper', system: readQuestionPaperSystemPrompt(label), user, files, reasoningEffort: 'medium', timeoutMs: 400_000 },
        ).then((a) => a.data),
      printedPart,
    )
    if (read.questions.length === 0 && read.unread.length > 0) throw blocked(read.unread)
    return { questions: read.questions, notRead: read.notRead, unread: read.unread, duration_minutes: null, paper_code: null, booklet_code: null }
  },
}
