/**
 * Kerala PSC's list of OMR question papers and answer keys — pure logic, ZERO I/O. A paper's question
 * PDF is listed on its "Provisional Answer Key" row; the Final Answer Key comes weeks later on a row
 * of its own. The two are paired by question paper code and medium.
 *
 * Reuse: PSC's copyright page allows reproduction when accurate and the source is prominently named
 * (https://www.keralapsc.gov.in/copyright). Its hyperlinking policy needs permission for deep links and
 * forbids framing (https://www.keralapsc.gov.in/hyperlinking-policy) — so we keep our own copy, show
 * "Source: Kerala PSC", and never link to or embed their files.
 */
import { normalizePaperCode, paperCodeMedium } from './answer-key'

export const PSC_SOURCE = 'Kerala PSC'

export interface PscRow {
  post: string
  details: string
  kind: string
  questionUrls: string[]
  keyUrls: string[]
}

export interface PscPaper {
  /** Unique per paper and medium: "85/26-M", or "90/26" for a single-medium code. */
  pscCode: string
  examName: string
  year: number
  title: string
  questionUrl: string
  keyUrl: string
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#039': "'" }
const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#039|amp|lt|gt|quot|nbsp);/g, (_, e: string) => entities[e])
    .replace(/\s+/g, ' ')
    .trim()
const pdfLinks = (html: string) => [...html.matchAll(/href="([^"]+\.pdf)"/gi)].map((m) => m[1].replace(/&amp;/g, '&'))

/** The list page's table rows. Columns: Post, Details, key kind, Question Paper, Answer key, Uploaded on. */
export function parsePscList(html: string): PscRow[] {
  const rows: PscRow[] = []
  for (const [, row] of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1])
    if (cells.length < 5) continue
    rows.push({ post: plain(cells[0]), details: plain(cells[1]), kind: plain(cells[2]), questionUrls: pdfLinks(cells[3]), keyUrls: pdfLinks(cells[4]) })
  }
  return rows
}

const codeOf = (row: PscRow) => {
  const text = /Question Paper Code\s*:?\s*(.{0,30})/i.exec(row.details)?.[1] ?? null
  return { code: normalizePaperCode(text), medium: paperCodeMedium(text) }
}

const fileName = (url: string) => {
  try {
    return decodeURIComponent(url.split('/').pop() ?? '')
  } catch {
    return url.split('/').pop() ?? ''
  }
}

/** The medium a question PDF's name carries: "85-26-M (A).pdf", "102-2026-K_A.pdf", "099-26T.pdf". */
const fileMedium = (url: string) => /\d[\s_-]*([MTK])(?![a-z])/i.exec(fileName(url))?.[1].toUpperCase() ?? null

/** "VILLAGE FIELD ASSISTANT (TVM,PTA) - REVENUE DEPT" → "Village Field Assistant". */
export function examNameOfPost(post: string): string {
  const head = post.split(/\s+-\s*|-\s+|\s*\(/)[0].replace(/\s+/g, ' ').trim()
  const first = head.split(/\s*\/\s*|,\s*/)[0] || head
  const name = first === first.toUpperCase() ? first.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : first
  return name.replace(/\b(i{1,3}|iv)\b/gi, (n) => n.toUpperCase()).slice(0, 120)
}

const yearOf = (row: PscRow) => {
  const m = /Date Of Test\s*:?\s*\d{1,2}[-/ .](?:\d{1,2}|[A-Za-z]{3,9})[-/ .](20\d{2})/i.exec(row.details)
  return m ? Number(m[1]) : null
}

/**
 * The papers that can be imported: each Final Answer Key with its question PDF. English and Malayalam
 * only (Tamil and Kannada versions are left out). A pair that is not certain is left out.
 */
export function pairPapers(finalRows: PscRow[], paperRows: PscRow[]): PscPaper[] {
  const out: PscPaper[] = []
  const seen = new Set<string>()
  for (const key of finalRows) {
    if (!/final answer key/i.test(key.kind) || key.keyUrls.length !== 1) continue
    const { code, medium } = codeOf(key)
    if (!code || medium === 'T' || medium === 'K') continue
    const pscCode = medium ? `${code}-${medium}` : code
    if (seen.has(pscCode)) continue
    const paper = paperRows.find((r) => r.questionUrls.length > 0 && codeOf(r).code === code)
    if (!paper) continue
    // A code set in several mediums lists one PDF each: take only the one named for this medium.
    const matches = medium ? paper.questionUrls.filter((u) => fileMedium(u) === medium) : paper.questionUrls
    const single = medium && paper.questionUrls.length === 1 && fileMedium(paper.questionUrls[0]) === null
    const questionUrl = single ? paper.questionUrls[0] : matches.length === 1 ? matches[0] : null
    const year = yearOf(key) ?? yearOf(paper)
    const examName = examNameOfPost(paper.post || key.post)
    if (!questionUrl || !year || !examName) continue
    seen.add(pscCode)
    out.push({ pscCode, examName, year, title: `${examName} ${year} (${pscCode})`, questionUrl, keyUrl: key.keyUrls[0] })
  }
  return out
}
