import 'server-only'
import sharp from 'sharp'
import { normalizeFileType, type LlmFile } from '@/modules/ai/domain/files'
import { QuestionPaperValidationError } from '../application/question-paper'
import { LlmContentFilterError, LlmIncompleteError } from '@/modules/ai/application/ports'
import { isRateLimited, readInPieces, waitOutRateLimit } from '@/modules/ai/domain/pieces'
import { groupOf, insertFound, joinPageGroups, missingNumbers } from '../domain/page-groups'
import { printedKey, printedKeyNote, printedQuestions, type PrintedQuestion } from '../domain/printed-questions'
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
    const pages = await pageImages(file)
    const groups: LlmFile[][] = []
    for (let i = 0; i < pages.length; i += PAGES_PER_CALL) groups.push(pages.slice(i, i + PAGES_PER_CALL))
    const ask = (files: LlmFile[]) =>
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
      ).then((a) => a.data)
    const texts = await pageTexts(file)
    const unread: number[] = []
    const fromText = (page: number) => {
      const own = printedQuestions(texts, page)
      return own.complete ? printedPart(own.questions) : null
    }
    const parts: ReadPaper[] = []
    for (let i = 0; i < groups.length; i += CALLS_AT_ONCE) {
      const done = await Promise.all(groups.slice(i, i + CALLS_AT_ONCE).map((files, j) => readInPieces(files, ask, (err) => err instanceof LlmIncompleteError, (i + j) * PAGES_PER_CALL + 1, fromText)))
      for (const d of done) {
        parts.push(...d.parts)
        unread.push(...d.unread)
      }
    }
    // Staff publish this as a whole paper, so a missing page is said, never dropped quietly.
    if (unread.length > 0) throw blocked(unread)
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

/**
 * The AI copies an uploaded paper's MCQs for one of the app's own exams (weekly exam, Smart Topics exam).
 * A file is read in groups of pages, side by side: a whole paper in one call ran past the AI's time limit.
 */
export const aiQuestionPaperReader: QuestionPaperReader = {
  async read({ label, file, text }, actorId) {
    const ask = (user: string, files: LlmFile[]) =>
      waitOutRateLimit(() =>
        askForObject(
          { llm, usage: aiUsageWriter },
          { feature: 'question_paper_read', actorId },
          { schema: ReadPaperSchema, name: 'question_paper', system: readQuestionPaperSystemPrompt(label), user, files, reasoningEffort: 'medium', timeoutMs: 400_000 },
        ),
      ).then(
        (a) => a.data,
        (err) => {
          throw isRateLimited(err) ? new QuestionPaperValidationError('the AI is busy right now. Nothing was added; try again in a few minutes') : err
        },
      )

    if (text || !file) {
      try {
        // A Word / Excel / CSV file arrives as its text.
        return await ask(`Copy the questions from this paper. Its text was taken from a document or spreadsheet, so a question and its options may be split across cells or lines:\n\n${text ?? ''}`, [])
      } catch (err) {
        if (!(err instanceof LlmContentFilterError)) throw err
        // Copy the questions from the text itself instead.
        const own = printedQuestions([text ?? ''], 1)
        if (own.questions.length === 0) throw err
        if (!own.complete) throw blocked([1])
        return printedPart(own.questions)
      }
    }

    const pages = await pageImages(file)
    const texts = await pageTexts(file)
    // The model may answer a question itself when it sees no key, so every group must know the paper's key:
    // as text when it can be copied out, else by showing each group the last page.
    const keyNote = printedKeyNote(texts)
    /** Pages of the paper, then up to two more: the page after them, and the final page when the key may be on it. */
    const askPages = (some: LlmFile[], only?: number[]) => {
      const after = pages.indexOf(some[some.length - 1]) + 1
      const extra: LlmFile[] = after < pages.length ? [pages[after]] : []
      const notes = [only ? `Copy ONLY the questions printed with these numbers, wherever they are on the attached pages: ${only.join(', ')}. They were missed before, so look carefully.` : 'Copy the questions from the attached pages of the paper.']
      if (extra.length && !only) notes.push(`Attached page ${some.length + 1} is the page after these: use it ONLY to finish a question that begins on an earlier attached page and runs over. Do not copy a question that begins on it.`)
      if (!keyNote && after < pages.length - 1) {
        extra.push(pages[pages.length - 1])
        notes.push("The LAST attached page is the paper's final page, there only in case it holds the answer key: use its answers, but do not copy any question from it.")
      } else if (!keyNote && extra.length) notes.push('If that page holds the answer key, use its answers.')
      if (!only && some[0] !== pages[0]) notes.push('If the first page starts in the middle of a question (its number is on a page you were not given), leave that question out.')
      return ask(keyNote + notes.join(' '), [...some, ...extra])
    }
    const readPages = (some: LlmFile[]) =>
      askPages(some).catch((err) => {
        // Down to one page, the blame may lie with the pages shown beside it: read it alone before giving up.
        if (some.length > 1 || pages.length === 1 || !(err instanceof LlmIncompleteError)) throw err
        return ask(`${keyNote}Copy the questions from the attached page of the paper.`, some)
      })
    const fromText = (page: number) => {
      const own = printedQuestions(texts, page)
      return own.complete ? printedPart(own.questions) : null
    }
    const groups: LlmFile[][] = []
    for (let i = 0; i < pages.length; i += PAGES_PER_CALL) groups.push(pages.slice(i, i + PAGES_PER_CALL))
    const read: ReadPaper['questions'][] = []
    const unread: number[] = []
    for (let i = 0; i < groups.length; i += CALLS_AT_ONCE) {
      const done = await Promise.all(groups.slice(i, i + CALLS_AT_ONCE).map((some, j) => readInPieces(some, readPages, (err) => err instanceof LlmIncompleteError, (i + j) * PAGES_PER_CALL + 1, fromText)))
      for (const d of done) {
        // A group read in smaller pieces overlaps inside itself too.
        read.push(joinPageGroups(d.parts.map((p) => p.questions)).flat())
        unread.push(...d.unread)
      }
    }
    if (unread.length > 0) throw blocked(unread)

    const joined = joinPageGroups(read)
    let questions = joined.flat()
    // The numbering shows what was passed over: look for those once more, on the pages where they must be.
    const keyNumbers = keyNote ? [...printedKey(texts).keys()] : []
    const missing = missingNumbers(questions, keyNumbers)
    if (missing.length > 0) {
      const byGroup = new Map<number, number[]>()
      for (const n of missing) {
        const g = groupOf(joined, n)
        byGroup.set(g, [...(byGroup.get(g) ?? []), n])
      }
      const again = [...byGroup]
      for (let i = 0; i < again.length; i += CALLS_AT_ONCE) {
        const found = await Promise.all(
          again.slice(i, i + CALLS_AT_ONCE).map(([g, numbers]) =>
            askPages(groups[g], numbers).catch((err) => {
              // The rest of the paper is good: say these were not read rather than lose it all.
              console.error('[exam-papers] could not re-read questions', numbers.join(', '), err)
              return null
            }),
          ),
        )
        questions = insertFound(questions, found.flatMap((f) => f?.questions ?? []), missing)
      }
    }
    const there = new Set(questions.map((q) => q.number))
    return { questions, notRead: missing.filter((n) => !there.has(n)), duration_minutes: null, paper_code: null, booklet_code: null }
  },
}
