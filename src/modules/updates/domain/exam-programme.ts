/**
 * KERALA PSC EXAMINATION PROGRAMME — pure logic, ZERO I/O.
 *
 * Kerala PSC publishes each month's exams as a PDF table on keralapsc.gov.in/examinations
 * ("EXAMINATION PROGRAMME FOR THE MONTH OF … (FINALIZED AFTER DATE OF CONFIRMATION)"). The app
 * reads the finalised ones and fills the exam calendar, so the "Next exam" card is never empty.
 *
 * LEGAL: Kerala PSC's copyright policy (keralapsc.gov.in/copyright) allows its material to be
 * reproduced free of charge without specific permission, accurately and with the source
 * acknowledged. We keep only facts (post, date, where) and name Kerala PSC as the source.
 *
 * The PDF is a table whose cells span several text lines, so it is read by POSITION: each row
 * starts with its serial number and category number at the left edge; the post's name, the exam
 * date (a date with a weekday under it) and the candidate count are the text nearest that row.
 */

export const PROGRAMME_PAGE_URL = 'https://www.keralapsc.gov.in/examinations'
/** Listing pages read (newest first): the current month's programme can be on the second. */
export const PROGRAMME_LIST_PAGES = 2
/** Stored on the exam dates it fills, so a re-check replaces them and never touches staff's own. */
export const PROGRAMME_SOURCE = 'Kerala PSC'
/** `news_source` key of this check. Stable — never renamed. */
export const PROGRAMME_SOURCE_ID = 'kerala-psc-exam-programme'
/** The programme changes a few times a month at most. */
export const PROGRAMME_RECHECK_MS = 6 * 60 * 60_000

const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER']

export interface ProgrammeLink {
  url: string
  /** The month the programme covers, 'YYYY-MM'. */
  month: string
  /** A "MODIFIED" programme replaces the first one for its month. */
  modified: boolean
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"')

/** The FINALISED programmes linked from a listing page, in page order. Drafts "for submitting confirmation" are skipped. */
export function programmeLinks(html: string, base = PROGRAMME_PAGE_URL): ProgrammeLink[] {
  const links: ProgrammeLink[] = []
  for (const m of html.matchAll(/<a\s[^>]*href="([^"]+\.pdf)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const text = decode(m[2].replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim().toUpperCase()
    if (!/EXAMINATION PROGRAMME/.test(text) || !/FINALI[SZ]ED/.test(text)) continue
    const when = text.match(new RegExp(`MONTH OF (${MONTHS.join('|')}),?\\s*(20\\d\\d)`))
    if (!when) continue
    let url: string
    try {
      const u = new URL(decode(m[1]), base)
      if (u.hostname !== 'www.keralapsc.gov.in' && u.hostname !== 'keralapsc.gov.in') continue
      u.protocol = 'https:'
      url = u.toString()
    } catch {
      continue
    }
    links.push({ url, month: `${when[2]}-${String(MONTHS.indexOf(when[1]) + 1).padStart(2, '0')}`, modified: /MODIFIED/.test(text) })
  }
  return links
}

/** One programme per month from `fromMonth` on: a modified one over the first, else the one listed first (newest). */
export function pickProgrammes(links: ProgrammeLink[], fromMonth: string): ProgrammeLink[] {
  const best = new Map<string, ProgrammeLink>()
  for (const l of links) {
    if (l.month < fromMonth) continue
    const have = best.get(l.month)
    if (!have || (l.modified && !have.modified)) best.set(l.month, l)
  }
  return [...best.values()].sort((a, b) => a.month.localeCompare(b.month))
}

// ── reading the table ────────────────────────────────────────────────────────

/** A line of text on a PDF page, with its top-left corner and width (PDF points). */
export interface PdfLine {
  page: number
  x: number
  y: number
  w: number
  text: string
}

export interface ProgrammeExam {
  catNo: string
  post: string
  /** "Statewide", or the district(s). */
  place: string | null
  examOn: string // 'YYYY-MM-DD'
  candidates: number | null
}

const WEEKDAY = /^(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY)\b/i
const DATE = /^(\d{2})[/.](\d{2})[/.](20\d\d)$/
const CAT_NO = /^\d{1,3}\/20\d\d$/
const STOP = /POSTPONED|CANCELLED|CANCELED|DEFERRED/i

/** Where the columns are, read from the header; the defaults fit every programme seen so far. */
function columns(lines: PdfLine[]) {
  const head = (re: RegExp) => lines.find((l) => re.test(l.text.trim()))
  const name = head(/^Name of Post/i)
  const dept = head(/^Department/i)
  const place = head(/^Statewide/i)
  const cand = head(/^candidates/i)
  const mid = (l: PdfLine) => l.x + l.w / 2
  return {
    // Post name: right of the category number, left of the department.
    nameEnd: name && dept ? (mid(name) + mid(dept)) / 2 : 220,
    placeFrom: place ? place.x - 15 : 330,
    placeTo: place ? place.x + 70 : 400,
    candFrom: cand ? cand.x - 15 : 700,
  }
}

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/(^|[\s(/.-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())
    .replace(/\b(Of|In|The|And|For|From|To|By|On|At)\b/g, (w) => w.toLowerCase())
    .replace(/\b(Ii|Iii|Iv|Vi|Vii|Gr|Ld|Ldv|Hdv|Oa|Ldc|Lgs|Lpsa|Upsa|Hsa|Hsst|Kseb|Ksrtc|Ksfe|Ksebl|Kwa|Ndr|Ncc|Ksssa)\b/g, (w) => w.toUpperCase())
    .replace(/^\p{Ll}/u, (c) => c.toUpperCase())

/** The post's name as a short title: no recruitment method, no "(by transfer …)" or "Main Examination". */
export function cleanPost(raw: string): string {
  let s = raw.replace(/\s+/g, ' ').replace(/^Name of Post\s*/i, '').trim()
  // Everything from the recruitment method on is detail, not the post (it may hold nested brackets).
  s = s.replace(/\(\s*(BY TRANSFER|SR FOR|NCA|SPECIAL RECRUITMENT|FROM AMONG)[\s\S]*$/i, ' ')
  s = s.replace(/[-–]\s*(DIRECT|BY TRANSFER|NCA|SPECIAL|SR\b)[\s\S]*$/i, ' ')
  s = s.replace(/\b(BY TRANSFER|NCA FOR|SR FOR|DICTATION AND TRANSCRIPTION)\b[\s\S]*$/i, ' ')
  s = s.replace(/\b(MAIN|PRELIMINARY|FINAL|COMMON)?\s*EXAMINATION\b[\s\S]*$/i, ' ')
  s = s.replace(/\s+/g, ' ').replace(/[\s,/–-]+$/, '').trim()
  const open = (s.match(/\(/g) ?? []).length - (s.match(/\)/g) ?? []).length
  if (open > 0) s += ')'.repeat(open)
  return titleCase(s).slice(0, 120)
}

const ymd = (m: RegExpMatchArray) => `${m[3]}-${m[2]}-${m[1]}`

/**
 * The exams in a programme. Rows marked postponed or cancelled are left out; a row whose
 * date cannot be found is left out rather than guessed.
 */
export function parseProgramme(lines: PdfLine[]): ProgrammeExam[] {
  const col = columns(lines)
  const clean = lines.map((l) => ({ ...l, text: l.text.replace(/\s+/g, ' ').trim() })).filter((l) => l.text)
  const byPage = new Map<number, typeof clean>()
  for (const l of clean) byPage.set(l.page, [...(byPage.get(l.page) ?? []), l])

  // Row anchors: a serial number at the far left with a category number just right of it, on one line.
  type Anchor = { page: number; y: number; catNo: string }
  const anchors: Anchor[] = []
  for (const [page, ls] of byPage) {
    for (const sl of ls) {
      if (sl.x > 45 || !/^\d{1,3}$/.test(sl.text)) continue
      const cat = ls.find((c) => c !== sl && Math.abs(c.y - sl.y) < 3 && c.x > sl.x && c.x < sl.x + 45 && CAT_NO.test(c.text))
      if (cat) anchors.push({ page, y: sl.y, catNo: cat.text })
    }
  }
  anchors.sort((a, b) => a.page - b.page || a.y - b.y)

  // Exam dates: a date with a weekday right under it (admission-ticket dates have none).
  type Dated = { page: number; y: number; examOn: string }
  const dates: Dated[] = []
  for (const [page, ls] of byPage) {
    for (const d of ls) {
      const m = d.text.match(DATE)
      if (!m) continue
      if (ls.some((w) => WEEKDAY.test(w.text) && w.y > d.y && w.y - d.y < 14 && Math.abs(w.x - d.x) < 25)) dates.push({ page, y: d.y, examOn: ymd(m) })
    }
  }

  const exams: ProgrammeExam[] = []
  let lastDate: string | null = null
  anchors.forEach((a, i) => {
    const prev = anchors[i - 1]
    const next = anchors[i + 1]
    // The row's band: halfway to the neighbouring rows on the same page.
    const top = prev && prev.page === a.page ? (prev.y + a.y) / 2 : -Infinity
    const bottom = next && next.page === a.page ? (a.y + next.y) / 2 : Infinity
    const own = (byPage.get(a.page) ?? []).filter((l) => l.y >= top && l.y < bottom)
    if (own.some((l) => STOP.test(l.text))) return

    const post = cleanPost(
      own
        .filter((l) => l.x > 75 && l.x + l.w / 2 < col.nameEnd)
        .sort((p, q) => p.y - q.y || p.x - q.x)
        .map((l) => l.text)
        .join(' '),
    )
    const place = own.find((l) => Math.abs(l.y - a.y) < 3 && l.x >= col.placeFrom && l.x <= col.placeTo)?.text ?? null
    const cand = own.find((l) => Math.abs(l.y - a.y) < 3 && l.x >= col.candFrom && /^\d[\d,]*$/.test(l.text))
    // A date cell can span rows (one date for a common test), so take the nearest one on the page;
    // a row with none on its page carries on from the row above.
    const near = dates.filter((d) => d.page === a.page).sort((p, q) => Math.abs(p.y - a.y) - Math.abs(q.y - a.y))[0]
    const examOn = near && Math.abs(near.y - a.y) < 160 ? near.examOn : lastDate
    if (!post || !examOn) return
    lastDate = examOn
    exams.push({
      catNo: a.catNo,
      post,
      place: place ? titleCase(place) : null,
      examOn,
      candidates: cand ? Number(cand.text.replace(/,/g, '')) : null,
    })
  })
  return exams
}

export interface ExamDay {
  title: string
  place: string | null
  examOn: string
  note: string | null
}

/**
 * One calendar entry per exam day from `today`: titled by that day's biggest exam (most candidates),
 * the others named in the note — so the countdown shows the exam most students are sitting.
 */
export function examDays(exams: ProgrammeExam[], today: string): ExamDay[] {
  const byDay = new Map<string, ProgrammeExam[]>()
  for (const e of exams) if (e.examOn >= today) byDay.set(e.examOn, [...(byDay.get(e.examOn) ?? []), e])
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([examOn, list]) => {
      const seen = new Set<string>()
      const posts = [...list].sort((a, b) => (b.candidates ?? 0) - (a.candidates ?? 0)).filter((e) => !seen.has(e.post) && seen.add(e.post))
      const [main, ...rest] = posts
      const others = rest.slice(0, 3).map((e) => e.post)
      const more = rest.length - others.length
      const note = [others.length ? `Also that day: ${others.join(', ')}${more > 0 ? ` and ${more} more` : ''}.` : '', 'Source: Kerala PSC examination programme.'].filter(Boolean).join(' ')
      return { title: main.post, place: main.place, examOn, note }
    })
}
