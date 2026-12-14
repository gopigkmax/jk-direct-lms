import 'server-only'
import sharp from 'sharp'
import { getStorage } from '@/modules/storage/application/storage'
import { MAX_FILE_BYTES, normalizeFileType, type LlmFile } from '@/modules/ai/domain/files'
import type { StoredFile } from '../application/ports'
import { notesEnd, type PageText } from '../domain/notes-cut'

/**
 * Handwritten-notes files as pages. A PDF is rendered page by page with mupdf (WASM,
 * no native install) and a photo is one page; the student's browser only ever
 * receives page IMAGES from a guarded route, never the PDF itself.
 */

type MuPdf = typeof import('mupdf')
let mupdf: Promise<MuPdf> | null = null
const loadMuPdf = () => (mupdf ??= import('mupdf'))

// A few recently used files, so scrolling through one PDF doesn't re-download it per page.
const cache = new Map<string, Uint8Array>()
const CACHE_MAX = 6

export async function fetchObjectBytes(key: string): Promise<Uint8Array | null> {
  const hit = cache.get(key)
  if (hit) return hit
  try {
    const storage = getStorage()
    const direct = storage.readObject ? await storage.readObject(key) : null
    if (direct) {
      cache.set(key, direct)
      return direct
    }
    const res = await fetch(await storage.presignDownload(key, 120))
    if (!res.ok) return null
    const bytes = new Uint8Array(await res.arrayBuffer())
    cache.set(key, bytes)
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string)
    return bytes
  } catch {
    return null
  }
}

const isPdf = (contentType: string, filename: string) => normalizeFileType(contentType, filename) === 'application/pdf'

/** How many pages a file shows: a PDF's page count, 1 for a photo. */
export async function countPages(bytes: Uint8Array, contentType: string, filename: string): Promise<number> {
  if (!isPdf(contentType, filename)) return 1
  try {
    const m = await loadMuPdf()
    return Math.max(1, m.Document.openDocument(bytes, 'application/pdf').countPages())
  } catch {
    return 1
  }
}

/** How many pages of a file are notes (see domain/notes-cut). Null when the file can't be fetched right now. */
export async function findNotesEnd(file: { storageKey: string; contentType: string; filename: string; pageCount: number }): Promise<number | null> {
  if (!isPdf(file.contentType, file.filename)) return file.pageCount
  const bytes = await fetchObjectBytes(file.storageKey)
  if (!bytes) return null
  try {
    const m = await loadMuPdf()
    const doc = m.Document.openDocument(bytes, 'application/pdf')
    const pages: PageText[] = []
    for (let i = 0; i < doc.countPages(); i++) {
      const page = doc.loadPage(i)
      const [, y0, , y1] = page.getBounds()
      const text = JSON.parse(page.toStructuredText('preserve-whitespace').asJSON()) as { blocks: { lines?: { text: string; bbox: { y: number } }[] }[] }
      pages.push({ height: y1 - y0, lines: text.blocks.flatMap((b) => b.lines ?? []).map((l) => ({ text: l.text, y: l.bbox.y - y0 })) })
    }
    return notesEnd(pages)
  } catch (err) {
    console.error('[mentorship] could not look for practice questions in', file.storageKey, err)
    return file.pageCount
  }
}

/** One page as a JPEG, about 1400px wide. `keep` below 1 shows only that much of it, from the top. */
export async function renderPage(bytes: Uint8Array, contentType: string, filename: string, index: number, keep = 1): Promise<Buffer | null> {
  if (!isPdf(contentType, filename)) {
    if (index !== 0) return null
    return sharp(bytes).rotate().resize({ width: 1400, withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()
  }
  const m = await loadMuPdf()
  const doc = m.Document.openDocument(bytes, 'application/pdf')
  if (index < 0 || index >= doc.countPages()) return null
  const page = doc.loadPage(index)
  const [x0, , x1] = page.getBounds()
  const scale = Math.min(3, Math.max(1, 1400 / Math.max(1, x1 - x0)))
  const png = page.toPixmap(m.Matrix.scale(scale, scale), m.ColorSpace.DeviceRGB, false, true).asPNG()
  const image = sharp(Buffer.from(png))
  if (keep < 1) {
    const { width = 0, height = 0 } = await image.metadata()
    image.extract({ left: 0, top: 0, width, height: Math.max(1, Math.round(height * keep)) })
  }
  return image.jpeg({ quality: 82 }).toBuffer()
}

// Rendered pages, so the second student (and the second look) gets a page without opening the PDF again.
// A stored file never changes (its key is unique), so a page rendered once stays right. ~200 KB each.
const pages = new Map<string, Buffer>()
const PAGES_MAX = 120
const rendering = new Map<string, Promise<Buffer | null>>()

/** One page of a stored file as a JPEG, rendered once and then served from memory. */
export async function renderStoredPage(file: { storageKey: string; contentType: string; filename: string }, index: number, keep = 1): Promise<Buffer | null> {
  const key = `${file.storageKey}#${index}@${keep}`
  const hit = pages.get(key)
  if (hit) {
    pages.delete(key)
    pages.set(key, hit) // most recently used goes last
    return hit
  }
  // Students asking for the same new page at once share one render.
  const running = rendering.get(key)
  if (running) return running
  const job = (async () => {
    const bytes = await fetchObjectBytes(file.storageKey)
    const jpeg = bytes ? await renderPage(bytes, file.contentType, file.filename, index, keep) : null
    if (jpeg) {
      pages.set(key, jpeg)
      if (pages.size > PAGES_MAX) pages.delete(pages.keys().next().value as string)
    }
    return jpeg
  })()
  rendering.set(key, job)
  try {
    return await job
  } finally {
    rendering.delete(key)
  }
}

/** The file as the AI model wants it, or null if it can't be read (too big, HEIC, …). */
export async function loadLlmFile(file: Pick<StoredFile, 'storageKey' | 'contentType' | 'filename' | 'bytes'>): Promise<LlmFile | null> {
  const type = normalizeFileType(file.contentType, file.filename)
  if (file.bytes > MAX_FILE_BYTES || !(type === 'application/pdf' || type === 'image/jpeg' || type === 'image/png' || type === 'image/webp')) return null
  const bytes = await fetchObjectBytes(file.storageKey)
  return bytes ? { bytes, contentType: type, fileName: file.filename } : null
}

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const OFFICE_BY_EXT: Record<string, string> = { docx: DOCX, xlsx: XLSX, csv: 'text/csv', txt: 'text/plain' }

/** Most text one Word / Excel / CSV file may hand the AI (about 400 questions' worth). */
const MAX_PAPER_TEXT = 200_000

/**
 * A question-bank file as the AI reads it: a PDF or photo goes as itself; a Word or Excel file is opened with
 * mupdf and its text taken out (no fonts needed, so Malayalam survives); a CSV is read as text. Null if it
 * can't be read (an old .doc, too big, missing).
 */
export async function loadPaperSource(file: Pick<StoredFile, 'storageKey' | 'contentType' | 'filename' | 'bytes'>): Promise<LlmFile | { text: string } | null> {
  const ext = file.filename.toLowerCase().split('.').pop() ?? ''
  const type = OFFICE_BY_EXT[ext] ?? normalizeFileType(file.contentType, file.filename)
  if (type !== DOCX && type !== XLSX && type !== 'text/csv' && type !== 'text/plain') return loadLlmFile(file)
  if (file.bytes > MAX_FILE_BYTES) return null
  const bytes = await fetchObjectBytes(file.storageKey)
  if (!bytes) return null
  if (type === 'text/csv' || type === 'text/plain') return { text: new TextDecoder().decode(bytes).slice(0, MAX_PAPER_TEXT) }
  try {
    const m = await loadMuPdf()
    const doc = m.Document.openDocument(bytes, type)
    const pages: string[] = []
    for (let i = 0; i < doc.countPages(); i++) pages.push(doc.loadPage(i).toStructuredText("preserve-whitespace").asText())
    return { text: pages.join('\n').slice(0, MAX_PAPER_TEXT) }
  } catch {
    return null
  }
}
