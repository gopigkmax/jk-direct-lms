/**
 * HOME-SCREEN UPDATES — pure logic, ZERO I/O.
 *
 * Staff post two kinds of news for everyone's home screen, and an exam calendar:
 *
 *   psc      PSC news, usually in Malayalam (notifications, exam dates, rank lists …)
 *   affairs  current affairs for the live desk (Kerala, national, science …)
 *   exam     a date in the exam calendar; the nearest one is the "next exam" countdown
 *
 * Dates are 'YYYY-MM-DD' strings in IST, like the rest of the app.
 */

export const NEWS_KINDS = ['psc', 'affairs'] as const
export type NewsKind = (typeof NEWS_KINDS)[number]

/** Categories per kind. The live desk filters and colours stories by these. */
export const CATEGORIES: Record<NewsKind, readonly string[]> = {
  psc: ['Notification', 'Exam date', 'Rank list', 'Result', 'General'],
  affairs: ['Kerala', 'National', 'International', 'Science', 'Economy', 'Sports', 'Awards', 'Environment'],
}

export interface NewsItemEntity {
  id: string
  kind: NewsKind
  category: string
  title: string
  summary: string | null
  link: string | null
  publishedAt: Date
  /** Where a gathered story came from ("Kerala PSC"); null when staff typed it in. */
  source?: string | null
}

export interface ExamDateEntity {
  id: string
  title: string
  place: string | null
  examOn: string
  note: string | null
}

export class UpdateValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UpdateValidationError'
  }
}

export class UpdateNotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found`)
    this.name = 'UpdateNotFoundError'
  }
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '')

export function normalizeNews(input: { kind?: unknown; category?: unknown; title?: unknown; summary?: unknown; link?: unknown }) {
  if (input.kind !== 'psc' && input.kind !== 'affairs') throw new UpdateValidationError('choose PSC news or current affairs')
  const kind: NewsKind = input.kind
  const category = text(input.category)
  if (!CATEGORIES[kind].includes(category)) throw new UpdateValidationError('choose a category')
  const title = text(input.title)
  if (!title) throw new UpdateValidationError('write the headline')
  if (title.length > 200) throw new UpdateValidationError('keep the headline under 200 characters')
  const summary = text(input.summary) || null
  if (summary && summary.length > 600) throw new UpdateValidationError('keep the detail under 600 characters')
  const rawLink = text(input.link)
  let link: string | null = null
  if (rawLink) {
    try {
      const u = new URL(rawLink)
      if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('protocol')
      link = u.toString()
    } catch {
      throw new UpdateValidationError('the link must be a web address (https://…)')
    }
  }
  return { kind, category, title, summary, link }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
function isDate(s: string) {
  if (!DATE_RE.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

export function normalizeExamDate(input: { title?: unknown; place?: unknown; examOn?: unknown; note?: unknown }, today: string) {
  const title = text(input.title)
  if (!title) throw new UpdateValidationError('name the exam')
  if (title.length > 120) throw new UpdateValidationError('keep the exam name short')
  const place = text(input.place) || null
  if (place && place.length > 80) throw new UpdateValidationError('keep the place short')
  const examOn = text(input.examOn)
  if (!isDate(examOn)) throw new UpdateValidationError('pick the exam date')
  if (examOn < today) throw new UpdateValidationError('that date has already passed')
  const note = text(input.note) || null
  if (note && note.length > 200) throw new UpdateValidationError('keep the note short')
  return { title, place, examOn, note }
}

/** Whole days from `today` to `date` (0 = today). */
export function daysUntil(today: string, date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
}

/** The nearest exam that has not passed (today counts), or null. */
export function nextExam<T extends Pick<ExamDateEntity, 'examOn'>>(exams: T[], today: string): T | null {
  return [...exams].filter((e) => e.examOn >= today).sort((a, b) => a.examOn.localeCompare(b.examOn))[0] ?? null
}

/** "now", "5m", "3h", "2d", then the date — how old a story is. */
export function age(at: Date, now: Date): string {
  const s = Math.max(0, Math.floor((now.getTime() - at.getTime()) / 1000))
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86_400) return `${Math.floor(s / 3600)}h`
  if (s < 7 * 86_400) return `${Math.floor(s / 86_400)}d`
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(at)
}
