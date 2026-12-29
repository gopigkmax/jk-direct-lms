/**
 * MONTHLY EXAMS — pure logic, ZERO I/O.
 *
 * Every month has one timed multiple-choice exam on each subject students also hand papers in for:
 * current affairs, maths and vocabulary. Like a Kerala PSC paper it is 100 questions for 100 marks. Each month's
 * exam is there by itself, closed; staff add its questions (and notes to read) and open it to students,
 * who find it on the subject's card on Tasks. It is deliberately NOT a weekly TaskKind: it has no week, no
 * circle on the week cards and no place in the weekly tallies.
 *
 * A month is 'YYYY-MM'; dates are 'YYYY-MM-DD' in IST.
 */
import { TaskValidationError, addDays, daysBetween, isDate, type TaskKind } from './task'

export const EXAM_SUBJECTS = ['current_affairs', 'maths', 'vocabulary'] as const satisfies readonly TaskKind[]
export type ExamSubject = (typeof EXAM_SUBJECTS)[number]

export const SUBJECT_NAME: Record<ExamSubject, string> = { current_affairs: 'Current affairs', maths: 'Maths', vocabulary: 'Vocabulary' }

export function isExamSubject(s: unknown): s is ExamSubject {
  return (EXAM_SUBJECTS as readonly unknown[]).includes(s)
}

export interface MonthlyExamEntity {
  id: string
  subject: ExamSubject
  month: string
  opensOn: string
  /** The last day it can be started (by the end of that day). */
  closesOn: string
  durationMinutes: number
  /** Staff have opened it to students. */
  published: boolean
}

/** A full Kerala PSC paper: 100 questions, a mark each, in 90 minutes. */
export const MONTHLY_QUESTIONS = 100
export const DEFAULT_MONTHLY_MINUTES = 90

/** Home shows "exam soon" from this many days before the exam opens. */
export const EXAM_SOON_DAYS = 3

/** How long after the month ends the exam may still be held. */
const LATE_DAYS = 14

export function isMonth(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s)
}

export function monthOf(date: string): string {
  return date.slice(0, 7)
}

/** "December 2026". */
export function monthLabel(month: string): string {
  return new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))
}

export function lastDayOf(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)
}

/** A month's exam as it starts out: closed to students; once opened, it can be sat until the month ends. */
export function defaultMonthlyExam(subject: ExamSubject, month: string): Omit<MonthlyExamEntity, 'id'> {
  return { subject, month, opensOn: `${month}-01`, closesOn: lastDayOf(month), durationMinutes: DEFAULT_MONTHLY_MINUTES, published: false }
}

/** Checks the dates and time limit staff typed for a month's exam. The last day defaults to the exam day. */
export function normalizeMonthlyExam(month: string, input: { opensOn?: unknown; closesOn?: unknown; durationMinutes?: unknown }): Pick<MonthlyExamEntity, 'opensOn' | 'closesOn' | 'durationMinutes'> {
  const { opensOn } = input
  if (!isDate(opensOn)) throw new TaskValidationError('pick the exam date')
  const closesOn = isDate(input.closesOn) ? input.closesOn : opensOn
  if (daysBetween(opensOn, closesOn) < 0) throw new TaskValidationError('the last day is before the exam date')
  if (daysBetween(`${month}-01`, opensOn) < 0 || daysBetween(addDays(lastDayOf(month), LATE_DAYS), closesOn) > 0) {
    throw new TaskValidationError('keep the dates within that month (or the two weeks after it)')
  }
  const minutes = input.durationMinutes === undefined || String(input.durationMinutes).trim() === '' ? DEFAULT_MONTHLY_MINUTES : Number(input.durationMinutes)
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 300) throw new TaskValidationError('time limit must be a whole number (1–300)')
  return { opensOn, closesOn, durationMinutes: minutes }
}

export type MonthlyStatus = 'upcoming' | 'open' | 'in_progress' | 'missed' | 'done'

export function monthlyStatus(exam: Pick<MonthlyExamEntity, 'opensOn' | 'closesOn'>, today: string, started: boolean, submitted: boolean): MonthlyStatus {
  if (submitted) return 'done'
  // Started before the last day ended: the timer decides, not the calendar.
  if (started) return 'in_progress'
  if (daysBetween(today, exam.opensOn) > 0) return 'upcoming'
  return daysBetween(exam.closesOn, today) > 0 ? 'missed' : 'open'
}

/**
 * The exam to put in front of a student: of those not handed in, the one that can be sat (or is coming)
 * soonest, else the one that closed last, so their marks and notes stay reachable until the next is set.
 */
export function currentMonthlyExam<T extends Pick<MonthlyExamEntity, 'opensOn' | 'closesOn'>>(exams: T[], today: string, handedIn: (e: T) => boolean = () => false): T | null {
  const ahead = exams.filter((e) => daysBetween(today, e.closesOn) >= 0 && !handedIn(e)).sort((a, b) => a.opensOn.localeCompare(b.opensOn))
  if (ahead[0]) return ahead[0]
  return [...exams].sort((a, b) => b.closesOn.localeCompare(a.closesOn))[0] ?? null
}

/**
 * The label for Home: null unless an exam is at most EXAM_SOON_DAYS away, or open now. Nothing for
 * someone who has handed it in, and no "open now" while it has no questions to sit.
 */
export function examSoonLabel(exam: Pick<MonthlyExamEntity, 'opensOn' | 'closesOn'> | null, today: string, own: { submitted?: boolean; questions?: number } = {}): string | null {
  if (!exam || own.submitted || daysBetween(today, exam.closesOn) < 0) return null
  const days = daysBetween(today, exam.opensOn)
  if (days > EXAM_SOON_DAYS) return null
  if (days > 1) return `Exam in ${days} days`
  if (days === 1) return 'Exam tomorrow'
  return own.questions === 0 ? null : 'Exam open now'
}
