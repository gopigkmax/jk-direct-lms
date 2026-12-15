import 'server-only'
import { getStorage } from '@/modules/storage/application/storage'
import { buildObjectKey } from '@/modules/storage/domain/object-key'
import type { PscImportDeps, PscSite } from '../application/psc-import'
import { parsePscList } from '../domain/psc-list'
import { aiPaperReader, pdfText } from './ai-paper-reader'
import { examPaperRepository } from './prisma-exam-paper-repository'

const SITE = 'https://www.keralapsc.gov.in'
/** The list's "key type" filter values. */
const TID = { final: 126, papers: 125 } as const
const MAX_PDF_BYTES = 25 * 1024 * 1024

/** Only PSC's own files over https: a link on the page can't send the server elsewhere. */
function siteUrl(url: string): string {
  const u = new URL(url, SITE)
  if (u.protocol !== 'https:' || !/^(www\.)?keralapsc\.gov\.in$/.test(u.hostname)) throw new Error('not a Kerala PSC address')
  return u.toString()
}

const get = (url: string) => fetch(siteUrl(url), { cache: 'no-store', signal: AbortSignal.timeout(90_000), headers: { 'user-agent': 'exam-prep-paper-import' } })

export const pscSite: PscSite = {
  async listRows(kind, page) {
    const res = await get(`/answerkey_omrexams?tid=${TID[kind]}&page=${page}`)
    if (!res.ok) throw new Error(`Kerala PSC’s list could not be opened (${res.status})`)
    return parsePscList(await res.text())
  },
  async fetchPdf(url) {
    const res = await get(url)
    if (!res.ok || Number(res.headers.get('content-length') ?? 0) > MAX_PDF_BYTES) return null
    const bytes = new Uint8Array(await res.arrayBuffer())
    const isPdf = bytes.length <= MAX_PDF_BYTES && new TextDecoder().decode(bytes.subarray(0, 5)) === '%PDF-'
    return isPdf ? bytes : null
  },
}

async function storePdf(folder: string, filename: string, bytes: Uint8Array): Promise<string> {
  const storage = getStorage()
  const key = buildObjectKey(folder, filename, () => crypto.randomUUID())
  if (storage.writeObject) await storage.writeObject(key, bytes, 'application/pdf')
  else {
    const signed = await storage.presignUpload({ key, contentType: 'application/pdf' })
    const res = await fetch(signed.url, { method: 'PUT', headers: signed.requiredHeaders, body: new Uint8Array(bytes) })
    if (!res.ok) throw new Error(`the file could not be saved (${res.status})`)
  }
  return key
}

export const pscImportDeps: PscImportDeps = { repo: examPaperRepository, site: pscSite, reader: aiPaperReader, storePdf, pdfText }
