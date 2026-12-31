import 'server-only'
import sharp from 'sharp'
import { getStorage } from '@/modules/storage/application/storage'
import { MAX_FILE_BYTES, normalizeFileType, type LlmFile } from '@/modules/ai/domain/files'
import type { StoredFile } from '../application/ports'
import { contentTypeOf } from '@/modules/storage/domain/content-type'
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

/** A file that arrived but shows nothing: damaged, cut short, or locked. The sender is told, so nobody hands in a blank page. */
export class FileUnreadableValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FileUnreadableValidationError'
  }
}

/** How many pages a file shows: a PDF's page count, 1 for a photo. Throws when it cannot be opened at all. */
export async function countPages(bytes: Uint8Array, contentType: string, filename: string): Promise<number> {
  if (!isPdf(contentType, filename)) {
    try {
      await renderPage(bytes, contentType, filename, 0)
      return 1
    } catch {
      throw new FileUnreadableValidationError('This photo could not be opened. Please take it again or pick another one.')
    }
  }
  let count = 0
  let locked = false
  try {
    const m = await loadMuPdf()
    const doc = m.Document.openDocument(bytes, 'application/pdf')
    locked = doc.needsPassword()
    count = locked ? 0 : doc.countPages()
  } catch {
    count = 0
  }
  if (locked) throw new FileUnreadableValidationError('This PDF has a password. Please remove it and upload again.')
  if (count < 1) throw new FileUnreadableValidationError('This PDF could not be opened. Please save it again and upload it.')
  return count
}

/** How many pages of a file are notes (see domain/notes-cut). Null when it can't be told right now: try again later. */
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
    return null
  }
}

/** Phones often leave harmless warnings in a photo: only a real fault stops it. */
const LENIENT = { failOn: 'error' } as const

/** The pixels of any photo type we accept, upright. An iPhone's HEIC and a BMP need their own readers. */
async function openPhoto(bytes: Uint8Array, contentType: string, filename: string) {
  const type = contentTypeOf({ name: filename, type: contentType })
  if (type === 'image/heic' || type === 'image/heif') {
    try {
      const { default: decode } = await import('heic-decode')
      const { width, height, data } = await decode({ buffer: bytes })
      // Turned upright by the decoder already.
      return sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width, height, channels: 4 } }).flatten({ background: '#fff' })
    } catch {
      // Some files are only named .heic: read them as what they are.
      return sharp(bytes, LENIENT).rotate()
    }
  }
  if (type === 'image/bmp') {
    const m = await loadMuPdf()
    return sharp(Buffer.from(new m.Image(bytes).toPixmap().asPNG()))
  }
  return sharp(bytes, LENIENT).rotate().flatten({ background: '#fff' })
}

/** One page as a JPEG, about 1400px wide. `keep` below 1 shows only that much of it, from the top. */
export async function renderPage(bytes: Uint8Array, contentType: string, filename: string, index: number, keep = 1): Promise<Buffer | null> {
  if (!isPdf(contentType, filename)) {
    if (index !== 0) return null
    return (await openPhoto(bytes, contentType, filename)).resize({ width: 1400, withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()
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

/** The file as the AI model wants it (a PDF, or an upright photo), or null if it can't be read. */
export async function loadLlmFile(file: Pick<StoredFile, 'storageKey' | 'contentType' | 'filename' | 'bytes'>): Promise<LlmFile | null> {
  const type = contentTypeOf({ name: file.filename, type: file.contentType })
  const pdf = type === 'application/pdf'
  if (!pdf && !type.startsWith('image/')) return null
  // A photo is made smaller below, so only a PDF has to fit as it is.
  if (pdf && file.bytes > MAX_FILE_BYTES) return null
  const bytes = await fetchObjectBytes(file.storageKey)
  if (!bytes) return null
  if (pdf) return { bytes, contentType: type, fileName: file.filename }
  try {
    // Upright, and no larger than a page image needs to be: phone photos are 4000px and more.
    const image = (await openPhoto(bytes, type, file.filename)).resize({ width: 2600, height: 2600, fit: 'inside', withoutEnlargement: true })
    return { bytes: await image.jpeg({ quality: 90 }).toBuffer(), contentType: 'image/jpeg', fileName: file.filename.replace(/\.[a-z0-9]+$/i, '') + '.jpg' }
  } catch (err) {
    console.error('[files] a photo could not be opened', file.filename, err)
    return null
  }
}

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** Excel saves "Unicode text" as UTF-16, and Notepad can too; everything else is UTF-8. */
function decodeText(bytes: Uint8Array): string {
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8'
  return new TextDecoder(utf16).decode(bytes)
}

/** Most text one Word / Excel / CSV file may hand the AI (about 400 questions' worth). */
const MAX_PAPER_TEXT = 200_000

/**
 * A question-bank file as the AI reads it: a PDF or photo goes as itself; a Word or Excel file is opened with
 * mupdf and its text taken out (no fonts needed, so Malayalam survives); a CSV is read as text. Null if it
 * can't be read (an old .doc, too big, missing).
 */
export async function loadPaperSource(file: Pick<StoredFile, 'storageKey' | 'contentType' | 'filename' | 'bytes'>): Promise<LlmFile | { text: string } | null> {
  const type = contentTypeOf({ name: file.filename, type: file.contentType })
  if (type !== DOCX && type !== XLSX && type !== 'text/csv' && type !== 'text/plain') return loadLlmFile(file)
  if (file.bytes > MAX_FILE_BYTES) return null
  const bytes = await fetchObjectBytes(file.storageKey)
  if (!bytes) return null
  if (type === 'text/csv' || type === 'text/plain') return { text: decodeText(bytes).slice(0, MAX_PAPER_TEXT) }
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
