/**
 * CRASH COURSE (CBA mains) — pure logic, ZERO I/O.
 *
 * A short-lived section for every student: a banner on Home, one page of small topics, and a timed
 * multiple-choice exam per topic (one attempt each). The director switches it on and off; it also hides
 * itself after the night of the exam day. Dates are 'YYYY-MM-DD' in IST.
 */
import { addDays, daysBetween, isDate } from '@/modules/tasks/domain/task'

export const COURSE_ID = 'main'
export const DEFAULT_TOPIC_MINUTES = 20
export const MAX_TOPIC_QUESTIONS = 500

export class CrashCourseValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CrashCourseValidationError'
  }
}
export class CrashCourseNotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found`)
    this.name = 'CrashCourseNotFoundError'
  }
}
export class CrashCourseConflictError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CrashCourseConflictError'
  }
}

export interface CrashSettings {
  enabled: boolean
  heading: string
  subtitle: string | null
  /** The banner shows through the end of this day. */
  examOn: string | null
}

/** Shown to students: switched on, and the exam night has not passed. */
export function isLive(s: Pick<CrashSettings, 'enabled' | 'examOn'>, today: string): boolean {
  return s.enabled && !isOver(s, today)
}

/** The exam day is behind us: the section hides itself and its questions are cleared. */
export function isOver(s: Pick<CrashSettings, 'examOn'>, today: string): boolean {
  return !!s.examOn && daysBetween(today, s.examOn) < 0
}

/** Whole days from today to the exam day (0 = today); null when there is no date. */
export function daysToGo(examOn: string | null, today: string): number | null {
  return examOn ? Math.max(0, daysBetween(today, examOn)) : null
}

export function countdownLabel(examOn: string | null, today: string): string | null {
  const d = daysToGo(examOn, today)
  if (d === null) return null
  return d === 0 ? 'Exam today' : d === 1 ? 'Exam tomorrow' : `${d} days to go`
}

/** Checks what the director typed for the banner. */
export function normalizeSettings(input: { enabled?: unknown; heading?: unknown; subtitle?: unknown; examOn?: unknown }, current: CrashSettings): CrashSettings {
  const heading = input.heading === undefined ? current.heading : String(input.heading).trim()
  if (!heading || heading.length > 80) throw new CrashCourseValidationError('give the banner a heading (up to 80 characters)')
  const subtitle = input.subtitle === undefined ? current.subtitle : String(input.subtitle ?? '').trim() || null
  if (subtitle && subtitle.length > 160) throw new CrashCourseValidationError('keep the line under the heading to 160 characters')
  let examOn = current.examOn
  if (input.examOn !== undefined) {
    if (input.examOn === null || input.examOn === '') examOn = null
    else if (isDate(input.examOn)) examOn = input.examOn
    else throw new CrashCourseValidationError('pick a valid exam date')
  }
  const enabled = input.enabled === undefined ? current.enabled : input.enabled === true
  return { enabled, heading, subtitle, examOn }
}

/** The questions an exam asks: the first `limit` in order, or all of them. */
export function askedQuestions<T>(questions: T[], limit: number | null): T[] {
  return limit === null ? questions : questions.slice(0, limit)
}

/** How many questions a topic's exam has. */
export const askedCount = (t: { questions: number; questionLimit: number | null }): number => (t.questionLimit === null ? t.questions : Math.min(t.questions, t.questionLimit))

/** "Questions in the exam": empty or missing means all of them. */
export function normalizeQuestionLimit(raw: unknown): number | null {
  if (raw === null || raw === undefined || String(raw).trim() === '') return null
  const n = Number(raw)
  if (!Number.isInteger(n) || n < 1 || n > MAX_TOPIC_QUESTIONS) throw new CrashCourseValidationError(`questions in the exam must be a whole number (1–${MAX_TOPIC_QUESTIONS})`)
  return n
}

export function normalizeTopic(input: { title?: unknown; durationMinutes?: unknown }): { title: string; durationMinutes: number } {
  const title = String(input.title ?? '').trim()
  if (!title || title.length > 120) throw new CrashCourseValidationError('give the topic a name (up to 120 characters)')
  const raw = input.durationMinutes
  const minutes = raw === undefined || String(raw).trim() === '' ? DEFAULT_TOPIC_MINUTES : Number(raw)
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 300) throw new CrashCourseValidationError('time limit must be a whole number (1–300)')
  return { title, durationMinutes: minutes }
}

/** The day after which the exam is over, for the director's note. */
export const hidesAfter = (examOn: string): string => addDays(examOn, 1)

/** Seconds from Start to hand-in, never more than the time limit. */
export function secondsTaken(startedAt: Date, now: Date, limitMinutes: number): number {
  return Math.min(limitMinutes * 60, Math.max(0, Math.round((now.getTime() - startedAt.getTime()) / 1000)))
}

export interface ResultRow {
  appUserId: string
  name: string
  topicId: string
  topic: string
  score: number
  total: number
  correct: number
  wrong: number
  seconds: number | null
  /** When it was handed in. */
  at: Date
}

export interface StudentResult {
  appUserId: string
  name: string
  /** Marks as a percentage of everything they have sat. */
  percent: number
  /** Right answers out of those they answered. */
  accuracy: number
  seconds: number
  topics: ResultRow[]
}

export const percentOf = (part: number, whole: number): number => (whole > 0 ? Math.max(0, Math.round((part / whole) * 100)) : 0)

/** One line per student, the most topics first, then the best marks. */
export function summarizeResults(rows: readonly ResultRow[]): StudentResult[] {
  const by = new Map<string, ResultRow[]>()
  for (const r of rows) by.set(r.appUserId, [...(by.get(r.appUserId) ?? []), r])
  return [...by.values()]
    .map((list) => {
      const sum = (f: (r: ResultRow) => number) => list.reduce((n, r) => n + f(r), 0)
      return {
        appUserId: list[0].appUserId,
        name: list[0].name,
        percent: percentOf(sum((r) => r.score), sum((r) => r.total)),
        accuracy: percentOf(sum((r) => r.correct), sum((r) => r.correct + r.wrong)),
        seconds: sum((r) => r.seconds ?? 0),
        topics: [...list].sort((a, b) => a.at.getTime() - b.at.getTime()),
      }
    })
    .sort((a, b) => b.topics.length - a.topics.length || b.percent - a.percent || a.name.localeCompare(b.name))
}

/** 95 → "1m 35s". */
export function durationLabel(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m ${s % 60}s` : `${s}s`
}
