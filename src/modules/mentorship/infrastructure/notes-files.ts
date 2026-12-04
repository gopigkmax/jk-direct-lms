import 'server-only'
import sharp from 'sharp'
import { getStorage } from '@/modules/storage/application/storage'
import { MAX_FILE_BYTES, normalizeFileType, type LlmFile } from '@/modules/ai/domain/files'
import type { StoredFile } from '../application/ports'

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

/** One page as a JPEG, about 1400px wide. */
export async function renderPage(bytes: Uint8Array, contentType: string, filename: string, index: number): Promise<Buffer | null> {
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
  return sharp(Buffer.from(png)).jpeg({ quality: 82 }).toBuffer()
}

// Rendered pages, so the second student (and the second look) gets a page without opening the PDF again.
// A stored file never changes (its key is unique), so a page rendered once stays right. ~200 KB each.
const pages = new Map<string, Buffer>()
const PAGES_MAX = 120
const rendering = new Map<string, Promise<Buffer | null>>()

/** One page of a stored file as a JPEG, rendered once and then served from memory. */
export async function renderStoredPage(file: { storageKey: string; contentType: string; filename: string }, index: number): Promise<Buffer | null> {
  const key = `${file.storageKey}#${index}`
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
    const jpeg = bytes ? await renderPage(bytes, file.contentType, file.filename, index) : null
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
