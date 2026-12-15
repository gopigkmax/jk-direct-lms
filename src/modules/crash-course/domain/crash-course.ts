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
export const MAX_TOPIC_QUESTIONS = 150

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
