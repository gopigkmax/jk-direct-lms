/**
 * NEWS GATHERING — pure logic, ZERO I/O.
 *
 * The app checks a few public RSS feeds — on a timer, and whenever Home is opened
 * and a feed is due — keeps what matters for a Kerala PSC aspirant, and PUBLISHES
 * it straight to everyone's home screen. There is no approval step; staff can
 * still delete a story on /updates.
 *
 * LEGAL: only sources whose own terms allow reuse are listed (see SOURCES). We keep
 * a headline and a short summary in our own words, name the source, and link to
 * the original only where the site allows deep links (else to its front page) — never its full text.
 */
import { z } from 'zod'
import { CATEGORIES, type NewsKind } from './updates'

export interface NewsSourceDef {
  /** Stable key — stored in `news_source.id`, never renamed. */
  id: string
  /** Shown with each story: where it came from. */
  name: string
  kind: NewsKind
  url: string
  /** Used when AI is not configured and nothing sorts the story. */
  fallbackCategory: string
  /** May we link straight to the story's own page? False when the site's policy asks permission for deep links. */
  deepLinks: boolean
  /** The site's front page — where a story opens when we may not link to its own page. */
  home: string
}

/**
 * Every source here was checked for reuse terms (2026-12-01):
 *  - Kerala PSC (keralapsc.gov.in/copyright): material "may be reproduced free of charge … without requiring
 *    specific permission", accurately, not misleadingly, with the source prominently acknowledged. Its
 *    hyperlinking policy asks prior permission to link directly to its pages, so stories are NOT deep-linked
 *    (deepLinks: false) — the source is named instead.
 *  - PIB, Government of India (pib.gov.in copyright policy): material may be reproduced free of charge with no
 *    prior approval, accurately and with the source acknowledged. Deep links are fine.
 * The Hindu was dropped: its terms could not be confirmed to allow use in a commercial app.
 */
export const SOURCES: readonly NewsSourceDef[] = [
  { id: 'kerala-psc', name: 'Kerala PSC', kind: 'psc', url: 'https://www.keralapsc.gov.in/rss.xml', fallbackCategory: 'General', deepLinks: false, home: 'https://www.keralapsc.gov.in/' },
  { id: 'pib-english', name: 'PIB · Government of India', kind: 'affairs', url: 'https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3&reg=3', fallbackCategory: 'National', deepLinks: true, home: 'https://www.pib.gov.in/' },
]

/** Where a story on Home opens: its own link, else its source's front page. Null for a staff post with no link. */
export function storyLink(link: string | null, source: string | null | undefined): string | null {
  return link ?? SOURCES.find((s) => s.name === source)?.home ?? null
}

/** Sources no longer used: their stories already on Home are hidden (see the updates repository). */
export const RETIRED_SOURCE_PREFIXES = ['The Hindu'] as const

/** A source is checked again only after this long — whoever asks (the timer, Home, or a staff "Check now"). */
export const RECHECK_AFTER_MS = 20 * 60_000

/** Most stories taken from one feed per check — the newest ones. Keeps AI calls small. */
export const MAX_PER_SOURCE = 15

/** Dated stories older than this are skipped (the PSC feed still carries pages from years ago). */
export const MAX_STORY_AGE_DAYS = 14

export function isDue(checkedAt: Date | null, now: Date): boolean {
  return !checkedAt || now.getTime() - checkedAt.getTime() >= RECHECK_AFTER_MS
}

/**
 * The stories worth looking at: dated ones within MAX_STORY_AGE_DAYS, newest first, then undated ones in
 * feed order (a feed with no dates lists its newest first) — capped at MAX_PER_SOURCE.
 */
export function freshItems(items: FeedItem[], now: Date): FeedItem[] {
  const oldest = now.getTime() - MAX_STORY_AGE_DAYS * 86_400_000
  const dated = items.filter((i) => i.publishedAt && i.publishedAt.getTime() >= oldest).sort((a, b) => b.publishedAt!.getTime() - a.publishedAt!.getTime())
  const undated = items.filter((i) => !i.publishedAt)
  return [...dated, ...undated].slice(0, MAX_PER_SOURCE)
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
  /** The story's own page, or null when the source does not allow deep links. */
  link: string | null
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
    drafts.push({ kind: source.kind, category, title, summary, link: source.deepLinks ? item.link : null, source: source.name })
  }
  return drafts
}

/**
 * Government press releases that are never exam material: courtesies, condolences, routine meetings.
 * Used only when no AI sorts the stories; the AI drops these by itself.
 */
const AFFAIRS_NOISE =
  /\b(obituary|condolences?|condoles|greets|greetings|wishes|congratulates|pays? (homage|tributes?)|tributes? to|birth anniversary|death anniversary|passing away|saddened|grief|shram samvad|capacity[- ]building|awareness programme|shares? an? (article|video|glimpses)|text of)\b/i

/** Without AI, current affairs: headlines as published, minus the obvious noise. */
export function affairsWithoutAi(source: NewsSourceDef, items: FeedItem[]): Draft[] {
  return draftsWithoutAi(source, items.filter((it) => !AFFAIRS_NOISE.test(it.title)))
}

/** Without AI: every story becomes a draft with its own headline and no summary — staff sort them. */
export function draftsWithoutAi(source: NewsSourceDef, items: FeedItem[]): Draft[] {
  return items.map((it) => ({ kind: source.kind, category: source.fallbackCategory, title: clip(it.title, 200), summary: null, link: source.deepLinks ? it.link : null, source: source.name }))
}
