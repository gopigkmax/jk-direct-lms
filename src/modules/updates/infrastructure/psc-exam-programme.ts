import { FeedFetchError } from '../application/gather'
import type { ProgrammeDeps, ProgrammeReader } from '../application/exam-programme'
import { PROGRAMME_LIST_PAGES, PROGRAMME_PAGE_URL, type PdfLine } from '../domain/exam-programme'
import { gatherRepository } from './prisma-gather-repository'
import { updatesRepository } from './prisma-updates-repository'

const MAX_PAGE_BYTES = 3_000_000
const MAX_PDF_BYTES = 15_000_000
const USER_AGENT = 'Mozilla/5.0 (compatible; JKDirectNewsReader/1.0)'

async function get(url: string, maxBytes: number): Promise<ArrayBuffer> {
  let res: Response
  try {
    res = await fetch(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(45_000), cache: 'no-store' })
  } catch {
    throw new FeedFetchError('Could not reach the Kerala PSC site — will try again')
  }
  if (!res.ok) throw new FeedFetchError(`The Kerala PSC site answered HTTP ${res.status}`)
  const body = await res.arrayBuffer()
  if (body.byteLength > maxBytes) throw new FeedFetchError('The Kerala PSC file was unexpectedly large')
  return body
}

type MuPdf = typeof import('mupdf')
let mupdf: Promise<MuPdf> | null = null
const loadMuPdf = () => (mupdf ??= import('mupdf'))

interface StextJson {
  blocks: Array<{ lines?: Array<{ bbox: { x: number; y: number; w: number }; text: string }> }>
}

/** Kerala PSC's examinations listing + programme PDFs, read with mupdf (already used for notes). */
export const pscProgrammeReader: ProgrammeReader = {
  async listing() {
    const pages: string[] = []
    for (let p = 0; p < PROGRAMME_LIST_PAGES; p++) {
      const url = p === 0 ? PROGRAMME_PAGE_URL : `${PROGRAMME_PAGE_URL}?tid=All&page=${p}`
      pages.push(new TextDecoder().decode(await get(url, MAX_PAGE_BYTES)))
    }
    return pages
  },

  async lines(url) {
    const { Document } = await loadMuPdf()
    const doc = Document.openDocument(new Uint8Array(await get(url, MAX_PDF_BYTES)), 'application/pdf')
    try {
      const lines: PdfLine[] = []
      for (let p = 0; p < doc.countPages(); p++) {
        const page = doc.loadPage(p)
        const text = page.toStructuredText('preserve-whitespace')
        const json = JSON.parse(text.asJSON()) as StextJson
        for (const b of json.blocks) for (const l of b.lines ?? []) lines.push({ page: p, x: l.bbox.x, y: l.bbox.y, w: l.bbox.w, text: l.text })
        text.destroy()
        page.destroy()
      }
      return lines
    } finally {
      doc.destroy()
    }
  },
}

export const programmeDeps: ProgrammeDeps = { gather: gatherRepository, updates: updatesRepository, reader: pscProgrammeReader }
