/**
 * NEWS GATHERING — pure logic, ZERO I/O.
 *
 * The app checks a few public RSS feeds on a timer, keeps what matters for a
 * Kerala PSC aspirant, and offers it to staff as a DRAFT. Nothing reaches a
 * student's home screen until a person approves it (status 'pending' → 'published').
 *
 * We keep only a headline and a short summary in our own words, plus the link
 * to the original — never the source's full text.
 */
import { z } from 'zod'
import { CATEGORIES, type NewsKind } from './updates'

export interface NewsSourceDef {
  /** Stable key — stored in `news_source.id`, never renamed. */
  id: string
  /** Shown to staff on each draft: where it came from. */
  name: string
  kind: NewsKind
  url: string
  /** Used when AI is not configured and nothing sorts the story. */
  fallbackCategory: string
}

// PSC news is not gathered yet — the Kerala PSC RSS feed was tried and set aside;
// a better source is still to be chosen. Staff post PSC news by hand meanwhile.
export const SOURCES: readonly NewsSourceDef[] = [
  { id: 'hindu-kerala', name: 'The Hindu · Kerala', kind: 'affairs', url: 'https://www.thehindu.com/news/national/kerala/feeder/default.rss', fallbackCategory: 'Kerala' },
  { id: 'hindu-national', name: 'The Hindu · National', kind: 'affairs', url: 'https://www.thehindu.com/news/national/feeder/default.rss', fallbackCategory: 'National' },
  { id: 'hindu-world', name: 'The Hindu · World', kind: 'affairs', url: 'https://www.thehindu.com/news/international/feeder/default.rss', fallbackCategory: 'International' },
  { id: 'hindu-scitech', name: 'The Hindu · Sci-Tech', kind: 'affairs', url: 'https://www.thehindu.com/sci-tech/feeder/default.rss', fallbackCategory: 'Science' },
  { id: 'hindu-economy', name: 'The Hindu · Economy', kind: 'affairs', url: 'https://www.thehindu.com/business/Economy/feeder/default.rss', fallbackCategory: 'Economy' },
  { id: 'hindu-sport', name: 'The Hindu · Sport', kind: 'affairs', url: 'https://www.thehindu.com/sport/feeder/default.rss', fallbackCategory: 'Sports' },
]

/** A source is checked again only after this long — whoever asks (the timer, or a staff "Check now"). */
export const RECHECK_AFTER_MS = 20 * 60_000

/** Most stories taken from one feed per check — the newest ones. Keeps AI calls small. */
export const MAX_PER_SOURCE = 15

export function isDue(checkedAt: Date | null, now: Date): boolean {
  return !checkedAt || now.getTime() - checkedAt.getTime() >= RECHECK_AFTER_MS
}

// ── reading RSS ──────────────────────────────────────────────────────────────

export interface FeedItem {
  title: string
  link: string
  /** The feed's own blurb, tags stripped — only for the AI to read, never stored. */
  description: string
  publishedAt: Date | null
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}

/** The text inside the first <tag>…</tag>, CDATA unwrapped, entities decoded, HTML stripped, spaces collapsed. */
function tagText(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'))
  if (!m) return ''
  let s = m[1].trim()
  const cdata = s.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/)
  if (cdata) s = cdata[1]
  // Feeds escape their HTML once (&lt;span&gt;), so decode first, then strip the tags.
  s = decodeEntities(s)
  s = s.replace(/<[^>]*>/g, ' ')
  s = decodeEntities(s)
  return s.replace(/\s+/g, ' ').trim()
}

function safeLink(raw: string): string | null {
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    u.hash = ''
    return u.toString()
  } catch {
    return null
  }
}

/**
 * The stories in an RSS 2.0 feed, newest first as the feed lists them.
 * Tolerant by design: a malformed item is skipped, never thrown on.
 */
export function parseRss(xml: string): FeedItem[] {
  const items: FeedItem[] = []
  const seen = new Set<string>()
  for (const m of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)) {
    const block = m[1]
    const title = tagText(block, 'title')
    const link = safeLink(tagText(block, 'link') || tagText(block, 'guid'))
    if (!title || !link || seen.has(link)) continue
    seen.add(link)
    const date = new Date(tagText(block, 'pubDate'))
    items.push({
      title: title.slice(0, 300),
      link,
      description: tagText(block, 'description').slice(0, 500),
      publishedAt: Number.isNaN(date.getTime()) ? null : date,
    })
  }
  return items
}

// ── sorting with AI ──────────────────────────────────────────────────────────

/** What the AI returns for each story it was shown, by its number in the list. */
export const TriageSchema = z.object({
  stories: z.array(
    z.object({
      n: z.number().int(),
      keep: z.boolean(),
      category: z.string(),
      title: z.string(),
      summary: z.string().nullable(),
    }),
  ),
})
export type Triage = z.infer<typeof TriageSchema>

export function triagePrompt(kind: NewsKind, sourceName: string, items: FeedItem[]) {
  const cats = CATEGORIES[kind].join(', ')
  const system =
    kind === 'psc'
      ? [
          'You sort updates from the Kerala Public Service Commission website for a coaching centre that prepares candidates for Kerala PSC exams.',
          'For each numbered update decide whether a PSC aspirant needs to know it: new notifications, exam dates and schedules, admission tickets, answer keys, rank lists, shortlists, results, interviews, syllabus changes. Departmental tests for serving staff, internal circulars and old archive pages are keep=false.',
          `category: exactly one of ${cats}.`,
          'title: a clear headline in Malayalam, at most 120 characters. Keep post names, departments and code numbers exactly as given (English is fine for those).',
          'summary: one or two short sentences in Malayalam saying what the candidate should do or know, in your own words; null if the update says nothing beyond its headline.',
          'Never invent dates, numbers or facts that are not in the update. Return every numbered update exactly once.',
        ].join('\n')
      : [
          'You pick current-affairs stories for a coaching centre that prepares candidates for Kerala PSC exams (LDC, LGS, degree-level, police and similar).',
          'For each numbered story decide whether it could plausibly become an exam question or helps general awareness: government schemes and policy, appointments, awards, firsts, reports and indices, science and space, economy and budgets, environment, major sports results, Kerala administration and development. Film reviews, celebrity news, crime, accidents, local politics and opinion pieces are keep=false.',
          `category: exactly one of ${cats}.`,
          'title: a plain English headline in your own words, at most 120 characters.',
          'summary: one or two sentences in your own words with the fact a candidate should remember; do not copy the source’s sentences. Null if unclear.',
          'Never invent facts that are not in the story. Return every numbered story exactly once.',
        ].join('\n')
  const user = `Source: ${sourceName}\n\n` + items.map((it, i) => `${i + 1}. ${it.title}${it.description && it.description !== it.title ? `\n   ${it.description}` : ''}`).join('\n')
  return { system, user }
}

export interface Draft {
  kind: NewsKind
  category: string
  title: string
  summary: string | null
  link: string
  source: string
}

const clip = (s: string, max: number) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}

/** Drafts from the AI's answer: kept stories only, a known category, sane lengths. A story the AI skipped or mangled is dropped. */
export function draftsFromTriage(source: NewsSourceDef, items: FeedItem[], triage: Triage): Draft[] {
  const drafts: Draft[] = []
  const used = new Set<number>()
  for (const s of triage.stories) {
    const item = items[s.n - 1]
    if (!item || used.has(s.n) || !s.keep) continue
    used.add(s.n)
    const title = clip(s.title, 200)
    if (!title) continue
    const category = CATEGORIES[source.kind].includes(s.category) ? s.category : source.fallbackCategory
    const summary = s.summary ? clip(s.summary, 600) || null : null
    drafts.push({ kind: source.kind, category, title, summary, link: item.link, source: source.name })
  }
  return drafts
}

/** Without AI: every story becomes a draft with its own headline and no summary — staff sort them. */
export function draftsWithoutAi(source: NewsSourceDef, items: FeedItem[]): Draft[] {
  return items.map((it) => ({ kind: source.kind, category: source.fallbackCategory, title: clip(it.title, 200), summary: null, link: it.link, source: source.name }))
}
