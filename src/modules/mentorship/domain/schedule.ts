/**
 * SMART TOPICS mentorship schedule — pure logic, ZERO I/O.
 *
 * A student's 90 days start on the day AFTER they join (so Day 1 is tomorrow),
 * because admissions arrive on different dates. Every 5th day an exam opens:
 *
 *   day  5, 10, 15, 20, 30, 35, …  → "window"  (covers its own 5 days)
 *   day 25, 50, 75                 → "mega"    (covers EVERY day so far: 1–25, 1–50, 1–75)
 *   day 90                         → "final"   (covers all 90 days)
 *
 * The four megas (25, 50, 75, 90) are full Kerala PSC papers: 100 questions in 90 minutes, +1 for a right
 * answer, −⅓ for a wrong one, 0 for one left blank. The 5-day exams have 25 questions, the same marking and
 * no time limit.
 *
 * An exam opens when the student reaches its day and stays open for a few days
 * (`windowDays`); after that it is "missed". One attempt only, and the answers
 * are revealed after submitting — see exam-status below.
 *
 * Dates are plain `YYYY-MM-DD` strings in the app's timezone (IST) so there is
 * no clock-time arithmetic anywhere in this file.
 */

export const PROGRAMME_DAYS = 90
export const APP_TIME_ZONE = 'Asia/Kolkata'

export type ExamKind = 'window' | 'mega' | 'final'

export interface ExamSlot {
  /** Opens when the student reaches this day. */
  dayNumber: number
  kind: ExamKind
  /** First and last day of topics the exam covers (inclusive). */
  coversFrom: number
  coversTo: number
  /** Days the exam stays open, counting the day it opens. */
  windowDays: number
  title: string
  /** Time allowed in minutes (the megas: 90), or null for no limit. */
  minutes: number | null
}

const WINDOW_DAYS: Record<ExamKind, number> = { window: 3, mega: 5, final: 7 }

/** Minutes a mega or the final gives for its 100 questions. */
export const MEGA_EXAM_MINUTES = 90

/** Every exam in the programme, in order: 17 windows/megas + the final. */
export function examSlots(): ExamSlot[] {
  const slots: ExamSlot[] = []
  for (let d = 5; d <= PROGRAMME_DAYS; d += 5) {
    const kind: ExamKind = d === PROGRAMME_DAYS ? 'final' : d % 25 === 0 ? 'mega' : 'window'
    const coversFrom = kind === 'window' ? d - 4 : 1
    const title =
      kind === 'final' ? 'Final mega exam' : kind === 'mega' ? `Mega exam · days ${coversFrom}–${d}` : `Exam window · days ${coversFrom}–${d}`
    slots.push({ dayNumber: d, kind, coversFrom, coversTo: d, windowDays: WINDOW_DAYS[kind], title, minutes: kind === 'window' ? null : MEGA_EXAM_MINUTES })
  }
  return slots
}

export function slotForDay(dayNumber: number): ExamSlot | null {
  return examSlots().find((s) => s.dayNumber === dayNumber) ?? null
}

// ── dates ────────────────────────────────────────────────────────────────────

/** Today's date in IST as `YYYY-MM-DD`. */
export function todayInAppZone(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

function toUtcMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function isDateString(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function addDays(date: string, n: number): string {
  return new Date(toUtcMs(date) + n * 86_400_000).toISOString().slice(0, 10)
}

/** The day someone joined → their Day 1 is the NEXT day. */
export function startDateFor(joinedOn: string): string {
  return addDays(joinedOn, 1)
}

/**
 * Which programme day it is for someone who started on `startsOn`.
 * 0 or less ⇒ hasn't started yet (Day 1 is still ahead). Above 90 ⇒ the
 * 90 days are over (the final exam window may still be open).
 */
export function dayNumberOn(startsOn: string, today: string): number {
  return Math.round((toUtcMs(today) - toUtcMs(startsOn)) / 86_400_000) + 1
}

/** Calendar date of a programme day for this student. */
export function dateOfDay(startsOn: string, dayNumber: number): string {
  return addDays(startsOn, dayNumber - 1)
}

// ── per-day and per-exam state ───────────────────────────────────────────────

/** The lowest-numbered day that is not finished yet (91 when all 90 are done). */
export function firstUnfinishedDay(finished: ReadonlySet<number>): number {
  let n = 1
  while (n <= PROGRAMME_DAYS && finished.has(n)) n += 1
  return n
}

/**
 * The furthest day a student may open: the calendar decides, nothing else. Each new date opens that date's
 * chapter even if earlier days were never saved, so a student who misses a day still sees the NEXT day's
 * chapter tomorrow. The unsaved days before it stay open to catch up on (they count as missed).
 */
export function unlockLimit(currentDay: number): number {
  return Math.min(currentDay, PROGRAMME_DAYS)
}

/**
 * What a day looks like on the path: `read` = saved, `today` = today's chapter, `behind` = its date has
 * passed and it was never saved (missed — still open to catch up), `locked` = its date hasn't come yet.
 */
export function dayState(dayNumber: number, currentDay: number, readDays: ReadonlySet<number>): 'locked' | 'today' | 'read' | 'behind' {
  if (readDays.has(dayNumber)) return 'read'
  if (dayNumber > unlockLimit(currentDay)) return 'locked'
  return dayNumber === currentDay ? 'today' : 'behind'
}

/**
 * The days a student has missed: their date is before today and they were never saved (quick check not
 * passed). Today never counts — there is still time. Oldest first.
 */
export function missedDays(currentDay: number, finished: ReadonlySet<number>): number[] {
  const out: number[] = []
  for (let n = 1; n < currentDay && n <= PROGRAMME_DAYS; n++) if (!finished.has(n)) out.push(n)
  return out
}

export type ExamState = 'locked' | 'open' | 'taken' | 'missed'

export function examState(slot: ExamSlot, currentDay: number, attempted: boolean): ExamState {
  if (attempted) return 'taken'
  if (currentDay < slot.dayNumber) return 'locked'
  if (currentDay >= slot.dayNumber + slot.windowDays) return 'missed'
  return 'open'
}

/** Whole days left in an open window, counting today (1 = closes tonight). */
export function windowDaysLeft(slot: ExamSlot, currentDay: number): number {
  return Math.max(0, slot.dayNumber + slot.windowDays - currentDay)
}

/** The next exam a student has not taken, and is not already over. */
export function nextExam(
  currentDay: number,
  attemptedDays: ReadonlySet<number>,
): { slot: ExamSlot; state: ExamState } | null {
  for (const slot of examSlots()) {
    const state = examState(slot, currentDay, attemptedDays.has(slot.dayNumber))
    if (state === 'open' || state === 'locked') return { slot, state }
  }
  return null
}

/** Headline for the top strip: "Day 23 of 90", "Starts tomorrow", "Complete". */
export function journeyHeadline(currentDay: number): string {
  if (currentDay < 1) return currentDay === 0 ? 'Your Day 1 starts tomorrow' : `Your Day 1 starts in ${1 - currentDay} days`
  if (currentDay > PROGRAMME_DAYS) return 'The 90 days are complete'
  return `Day ${currentDay} of ${PROGRAMME_DAYS}`
}

/** How many questions an exam should have before students reach it (shown to the director). */
export function examQuestionTarget(kind: ExamKind): number {
  return kind === 'window' ? 25 : 100
}
