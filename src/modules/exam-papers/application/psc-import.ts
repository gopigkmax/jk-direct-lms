/**
 * Bringing papers in from Kerala PSC: each new Final Answer Key with its question paper becomes a
 * DRAFT paper (our own copies, "Source: Kerala PSC"), questions read by AI, answers from the key.
 * Nothing is published: staff check the draft and publish it. Depends on ports only.
 */
import { parseAnswerKey } from '../domain/answer-key'
import { ExamPaperValidationError, examKeyOf } from '../domain/exam-papers'
import { normalizeReadQuestions } from '../domain/paper-reading'
import { PSC_SOURCE, pairPapers, type PscPaper, type PscRow } from '../domain/psc-list'
import type { ExamPaperRepository, PaperReader } from './ports'
import { keyFor } from './use-cases'

export interface PscSite {
  /** One page of the list, filtered to final keys or to question papers (provisional rows). */
  listRows(kind: 'final' | 'papers', page: number): Promise<PscRow[]>
  /** A PDF from their site, or null if it is not one. */
  fetchPdf(url: string): Promise<Uint8Array | null>
}

export interface PscImportDeps {
  repo: ExamPaperRepository
  site: PscSite
  reader: PaperReader
  /** Keeps our copy of a PDF in the private bucket and returns its key. */
  storePdf(folder: string, filename: string, bytes: Uint8Array): Promise<string>
  /** The text inside a PDF. */
  pdfText(bytes: Uint8Array): Promise<string>
}

export interface PscImportResult {
  imported: { id: string; title: string; questions: number; skipped: number }[]
  failed: { title: string; reason: string }[]
  /** Papers found that are still to come, on later runs. */
  waiting: number
}

/** A paper is only kept when most of it could be read; fewer means the reading went wrong. */
export const MIN_IMPORT_QUESTIONS = 50

/** The paper itself can't be used (a bad key, too few questions): trying again would only cost another AI reading. */
class PscPaperRejectedError extends Error {}

const FINAL_PAGES = 2
const PAPER_PAGES = 6

async function candidates(deps: PscImportDeps, retryRejected: boolean): Promise<PscPaper[]> {
  const rows = async (kind: 'final' | 'papers', pages: number) => (await Promise.all(Array.from({ length: pages }, (_, p) => deps.site.listRows(kind, p)))).flat()
  const found = pairPapers(await rows('final', FINAL_PAGES), await rows('papers', PAPER_PAGES))
  const codes = found.map((p) => p.pscCode)
  const have = new Set(await deps.repo.importedCodes(codes))
  const rejected = new Set(await deps.repo.rejectedCodes(codes))
  const fresh = found.filter((p) => !have.has(p.pscCode))
  // Rejected ones go last, and only when asked for.
  return [...fresh.filter((p) => !rejected.has(p.pscCode)), ...(retryRejected ? fresh.filter((p) => rejected.has(p.pscCode)) : [])]
}

async function importOne(deps: PscImportDeps, found: PscPaper, actorId: string | null) {
  const [paperPdf, keyPdf] = await Promise.all([deps.site.fetchPdf(found.questionUrl), deps.site.fetchPdf(found.keyUrl)])
  if (!paperPdf || !keyPdf) throw new Error('the PDF could not be downloaded')
  const keyText = await deps.pdfText(keyPdf)
  // A key with no readable table (a scan) is turned away before paying for an AI reading.
  if (parseAnswerKey(keyText).answers.size === 0) throw new PscPaperRejectedError('no answers could be read from the final key')
  const filename = `${found.pscCode.replace('/', '-')}.pdf`
  // Read and match first: a paper that can't be read leaves nothing behind.
  const raw = await deps.reader.read({ examName: found.examName, year: found.year, file: { bytes: paperPdf, contentType: 'application/pdf', fileName: filename } }, actorId)
  const { questions, skipped } = normalizeReadQuestions(raw, { key: keyFor(keyText, raw, { filename: decodeURIComponent(found.questionUrl.split('/').pop() ?? ''), pscCode: found.pscCode }) })
  if (questions.length < MIN_IMPORT_QUESTIONS) throw new PscPaperRejectedError(`only ${questions.length} questions could be read`)

  const examKey = examKeyOf(found.examName)
  const exam = (await deps.repo.findExamByKey(examKey)) ?? (await deps.repo.upsertExam(examKey, found.examName))
  const minutes = raw.duration_minutes
  const paper = await deps.repo.addPaper({
    examId: exam.id,
    year: found.year,
    title: found.title,
    source: PSC_SOURCE,
    createdById: actorId,
    pscCode: found.pscCode,
    durationMinutes: minutes !== null && minutes >= 1 && minutes <= 300 ? minutes : null,
  })
  try {
    const folder = `exam-papers/${paper.id}`
    const storageKey = await deps.storePdf(folder, filename, paperPdf)
    await deps.repo.setPaperFile(paper.id, { storageKey, filename, contentType: 'application/pdf', bytes: paperPdf.byteLength })
    const keyName = `final-key-${filename}`
    await deps.repo.setKeyFile(paper.id, { keyStorageKey: await deps.storePdf(folder, keyName, keyPdf), keyFilename: keyName })
    await deps.repo.addQuestions(paper.id, questions)
  } catch (e) {
    await deps.repo.deletePaper(paper.id) // half a paper would block its code for good
    throw e
  }
  return { id: paper.id, title: found.title, questions: questions.length, skipped }
}

/**
 * Import up to `max` new papers, newest key first. A paper that fails is reported and the next one
 * tried, at most three tries per wanted paper (each try costs an AI reading). One that can't be read is
 * remembered and left alone unless `retryRejected` (the staff button); a download or storage fault retries.
 */
export async function importPscPapers(deps: PscImportDeps, max: number, actorId: string | null, { retryRejected = false } = {}): Promise<PscImportResult> {
  const found = await candidates(deps, retryRejected)
  const out: PscImportResult = { imported: [], failed: [], waiting: 0 }
  let tried = 0
  for (const paper of found) {
    if (out.imported.length >= max || tried >= max * 3) break
    tried += 1
    try {
      out.imported.push(await importOne(deps, paper, actorId))
    } catch (e) {
      console.error('[exam-papers] PSC import failed for', paper.pscCode, e)
      const reason = e instanceof Error ? e.message : 'failed'
      out.failed.push({ title: paper.title, reason })
      if (e instanceof PscPaperRejectedError || e instanceof ExamPaperValidationError) await deps.repo.recordRejected(paper.pscCode, reason)
    }
  }
  out.waiting = found.length - out.imported.length
  return out
}
