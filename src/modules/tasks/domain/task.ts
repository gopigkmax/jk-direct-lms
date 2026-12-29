/**
 * WEEKLY TASKS domain — pure logic, ZERO I/O.
 *
 * Every week a student hands in three papers, written by hand and uploaded as
 * photos or a PDF, and sits one exam on the portions covered in class:
 *
 *   current_affairs  ~50 current-affairs questions and answers
 *   maths            30 maths questions with worked answers
 *   vocabulary       English + Malayalam vocabulary (idioms, synonyms … )
 *   exam             the weekly exam: multiple choice, timed, one attempt
 *
 * An exam only counts once it has questions: without any it is never to do, never missed, and in no total.
 *
 * A week starts on Monday. Dates are plain 'YYYY-MM-DD' strings in IST, so
 * there is no clock arithmetic here; "due on" means by the end of that day.
 */

export const TASK_KINDS = ['current_affairs', 'maths', 'vocabulary', 'exam'] as const
export type TaskKind = (typeof TASK_KINDS)[number]

export interface TaskKindInfo {
  kind: TaskKind
  title: string
  titleMl: string
  /** Upload a paper, or sit an exam. */
  mode: 'upload' | 'exam'
  /** Default due day, counted from Monday (0 = Monday … 6 = Sunday). */
  dueOffset: number
  /** Questions expected on the paper (null = no fixed number). */
  target: number | null
  /** Exam time limit in minutes. */
  durationMinutes: number | null
}

export const TASK_KIND_INFO: Record<TaskKind, TaskKindInfo> = {
  current_affairs: { kind: 'current_affairs', title: 'Current affairs', titleMl: 'ആനുകാലികം', mode: 'upload', dueOffset: 1, target: 50, durationMinutes: null },
  maths: { kind: 'maths', title: 'Maths', titleMl: 'ഗണിതം', mode: 'upload', dueOffset: 3, target: 30, durationMinutes: null },
  vocabulary: { kind: 'vocabulary', title: 'English & Malayalam vocabulary', titleMl: 'പദസമ്പത്ത്', mode: 'upload', dueOffset: 5, target: null, durationMinutes: null },
  exam: { kind: 'exam', title: 'Weekly exam', titleMl: 'പ്രതിവാര പരീക്ഷ', mode: 'exam', dueOffset: 6, target: null, durationMinutes: 30 },
}

export function isExamKind(kind: TaskKind): boolean {
  return TASK_KIND_INFO[kind].mode === 'exam'
}

export function isTaskKind(s: string): s is TaskKind {
  return (TASK_KINDS as readonly string[]).includes(s)
}

export interface TaskWeekEntity {
  id: string
  startsOn: string
  published: boolean
}

export interface WeeklyTaskEntity {
  id: string
  weekId: string
  kind: TaskKind
  title: string
  note: string | null
  opensOn: string
  dueOn: string
  target: number | null
  durationMinutes: number | null
}

export interface TaskFileEntity {
  id: string
  taskId: string
  appUserId: string
  filename: string
  contentType: string
  bytes: number
  pageCount: number
  createdAt: Date
}

export interface TaskReviewEntity {
  taskId: string
  appUserId: string
  status: 'checked' | 'redo'
  remark: string | null
  reviewedAt: Date
}

export interface TaskAttemptEntity {
  id: string
  taskId: string
  appUserId: string
  score: number
  total: number
  correct: number
  wrong: number
  answers: (number | null)[]
  createdAt: Date
}

export class TaskValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TaskValidationError'
  }
}

export class TaskNotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found`)
    this.name = 'TaskNotFoundError'
  }
}

export class TaskConflictError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TaskConflictError'
  }
}

// ── dates ────────────────────────────────────────────────────────────────────

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function isDate(s: unknown): s is string {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Days from `a` to `b` (negative when b is before a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
}

/** The IST calendar date of a moment, as 'YYYY-MM-DD'. */
export function dateInIst(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}

/** The Monday of the week `date` falls in. */
export function weekStartOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay() // 0 = Sunday
  return addDays(date, -((day + 6) % 7))
}

/** "Mon 24 Nov" style label. */
export function shortDate(date: string): string {
  return new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}

/** "24 – 30 Nov" style label for a week. */
export function weekLabel(startsOn: string): string {
  const end = addDays(startsOn, 6)
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
  const sameMonth = startsOn.slice(0, 7) === end.slice(0, 7)
  return sameMonth ? `${fmt(startsOn, { day: 'numeric' })} – ${fmt(end, { day: 'numeric', month: 'short' })}` : `${fmt(startsOn, { day: 'numeric', month: 'short' })} – ${fmt(end, { day: 'numeric', month: 'short' })}`
}

// ── setting up a week ────────────────────────────────────────────────────────

/** The four standard tasks of a week, on their default days. The exam closes on Sunday, and opens earlier once its paper is in (examOpensOn). */
export function defaultWeekTasks(startsOn: string): Omit<WeeklyTaskEntity, 'id' | 'weekId'>[] {
  if (!isDate(startsOn) || weekStartOf(startsOn) !== startsOn) throw new TaskValidationError('a week starts on a Monday')
  return TASK_KINDS.map((kind) => {
    const info = TASK_KIND_INFO[kind]
    const dueOn = addDays(startsOn, info.dueOffset)
    return {
      kind,
      title: info.title,
      note: null,
      opensOn: info.mode === 'exam' ? dueOn : startsOn,
      dueOn,
      target: info.target,
      durationMinutes: info.durationMinutes,
    }
  })
}

/**
 * A weekly exam opens the day its first question paper is read in, not on its closing day. With no paper
 * (or one whose questions are all gone) it keeps its set day, so questions typed by hand wait for that.
 */
export function examOpensOn(task: Pick<WeeklyTaskEntity, 'kind' | 'opensOn'>, firstPaperAt: Date | null): string {
  if (!isExamKind(task.kind) || !firstPaperAt) return task.opensOn
  const uploadedOn = dateInIst(firstPaperAt)
  return uploadedOn < task.opensOn ? uploadedOn : task.opensOn
}

/** Checks a staff edit of a task. Dates must sit inside the week (or a few days after it, for a late exam). */
export function normalizeTaskEdit(
  task: Pick<WeeklyTaskEntity, 'kind'>,
  weekStartsOn: string,
  input: { note?: unknown; opensOn?: unknown; dueOn?: unknown; target?: unknown; durationMinutes?: unknown },
): Pick<WeeklyTaskEntity, 'note' | 'opensOn' | 'dueOn' | 'target' | 'durationMinutes'> {
  const note = typeof input.note === 'string' ? input.note.trim() || null : null
  if (note && note.length > 2000) throw new TaskValidationError('the note is too long')
  if (!isDate(input.opensOn) || !isDate(input.dueOn)) throw new TaskValidationError('pick the dates')
  const opensOn = input.opensOn
  const dueOn = input.dueOn
  if (daysBetween(opensOn, dueOn) < 0) throw new TaskValidationError('the due date is before the open date')
  if (daysBetween(weekStartsOn, opensOn) < 0 || daysBetween(weekStartsOn, dueOn) > 13) {
    throw new TaskValidationError('keep the dates within this week (or the week after)')
  }
  const whole = (v: unknown, min: number, max: number, what: string): number | null => {
    if (v === null || v === undefined || String(v).trim() === '') return null
    const n = Number(v)
    if (!Number.isInteger(n) || n < min || n > max) throw new TaskValidationError(`${what} must be a whole number (${min}–${max})`)
    return n
  }
  const isExam = isExamKind(task.kind)
  const target = isExam ? null : whole(input.target, 1, 500, 'questions')
  const durationMinutes = isExam ? whole(input.durationMinutes, 1, 300, 'time limit') : null
  if (isExam && durationMinutes === null) throw new TaskValidationError('set the time limit')
  return { note, opensOn, dueOn, target, durationMinutes }
}

// ── where a student stands ───────────────────────────────────────────────────

/**
 * Does this task count for someone who joined on `joinedOn`? A task already due before they arrived was
 * never theirs to do: it must not show as missed on their first day. Unknown join date: every task counts.
 */
export function isTaskForJoiner(task: Pick<WeeklyTaskEntity, 'dueOn'>, joinedOn: string | null): boolean {
  return !joinedOn || daysBetween(joinedOn, task.dueOn) >= 0
}

/** What the student is asked to write, when the teacher left no note: the standard brief for the kind. */
export function defaultTaskBrief(task: Pick<WeeklyTaskEntity, 'kind' | 'target'>): string {
  const n = task.target
  switch (task.kind) {
    case 'current_affairs':
      return `Write ${n ?? 'about 50'} current-affairs questions with their answers, from this week's news. The Current affairs feed on Home is a good place to find them.`
    case 'maths':
      return `Solve ${n ?? 'about 30'} maths questions from this week's class, and show the working for each one.`
    case 'vocabulary':
      return `Write this week's English and Malayalam vocabulary: words, idioms, synonyms and antonyms, each with its meaning.${n ? ` Aim for ${n}.` : ' As many as you can.'}`
    case 'exam':
      return 'A timed multiple-choice exam on the portions covered in class this week. You get one attempt.'
  }
}

/** Does the task count towards what a student has to do? An upload always; an exam once it has questions. */
export function taskCounts(task: Pick<WeeklyTaskEntity, 'kind'>, questionCount: number): boolean {
  return !isExamKind(task.kind) || questionCount > 0
}

export type TaskStatus =
  | 'upcoming' // not open yet
  | 'open' // do it now
  | 'due_today'
  | 'overdue' // past due, nothing handed in (an upload can still be sent, late)
  | 'missed' // an exam whose day has passed
  | 'no_questions' // an exam's day came but it has no questions: nothing to do, nothing missed
  | 'in_progress' // exam started, not submitted
  | 'submitted' // handed in on time, waiting for the teacher
  | 'late' // handed in after the due date
  | 'redo' // the teacher asked for it again
  | 'done' // checked by the teacher, or exam submitted

export interface StatusInput {
  task: Pick<WeeklyTaskEntity, 'kind' | 'opensOn' | 'dueOn'>
  today: string
  /** Upload tasks: when the student first handed something in (IST date), or null. */
  firstUploadOn?: string | null
  /** Upload tasks: has anything been uploaded since the teacher asked for a redo? */
  uploadedAfterRedo?: boolean
  review?: Pick<TaskReviewEntity, 'status'> | null
  /** Exam tasks. `hasQuestions` is taken as true when left out. */
  hasQuestions?: boolean
  examStarted?: boolean
  examSubmitted?: boolean
}

export function taskStatus(i: StatusInput): TaskStatus {
  const { task, today } = i
  const before = daysBetween(today, task.opensOn) > 0
  const after = daysBetween(task.dueOn, today) > 0
  const dueToday = task.dueOn === today

  if (isExamKind(task.kind)) {
    if (i.examSubmitted) return 'done'
    // Started before the day ended: the timer decides, not the calendar.
    if (i.examStarted) return 'in_progress'
    if (before) return 'upcoming'
    if (i.hasQuestions === false) return 'no_questions'
    if (after) return 'missed'
    return dueToday ? 'due_today' : 'open'
  }

  if (i.review?.status === 'checked') return 'done'
  if (i.review?.status === 'redo' && !i.uploadedAfterRedo) return 'redo'
  if (i.firstUploadOn) return daysBetween(task.dueOn, i.firstUploadOn) > 0 ? 'late' : 'submitted'
  if (before) return 'upcoming'
  if (after) return 'overdue'
  return dueToday ? 'due_today' : 'open'
}

/** A week card's circle for one task: tick, cross, still open, or not open yet. */
export type TaskMark = 'done' | 'missed' | 'open' | 'upcoming'

export function markOf(s: TaskStatus): TaskMark {
  if (s === 'submitted' || s === 'late' || s === 'done') return 'done'
  if (s === 'overdue' || s === 'missed') return 'missed'
  if (s === 'upcoming' || s === 'no_questions') return 'upcoming'
  return 'open'
}

/** Handed in (or sat), whatever the teacher thinks of it yet. */
export function isHandedIn(s: TaskStatus): boolean {
  return s === 'submitted' || s === 'late' || s === 'done'
}

export const STATUS_LABEL: Record<TaskStatus, string> = {
  upcoming: 'Opens soon',
  open: 'To do',
  due_today: 'Due today',
  overdue: 'Overdue',
  missed: 'Missed',
  no_questions: 'No questions',
  in_progress: 'In progress',
  submitted: 'Submitted',
  late: 'Submitted late',
  redo: 'Redo',
  done: 'Done',
}

/** Exam timer: seconds left, never negative. */
export function secondsLeft(startedAt: Date, durationMinutes: number, now: Date): number {
  return Math.max(0, Math.floor((startedAt.getTime() + durationMinutes * 60_000 - now.getTime()) / 1000))
}

/** A submit arriving after the time limit is still marked, with a short grace for the network. */
export const SUBMIT_GRACE_SECONDS = 90

export function normalizeRemark(v: unknown): string | null {
  const s = typeof v === 'string' ? v.trim() : ''
  if (s.length > 500) throw new TaskValidationError('keep the remark under 500 characters')
  return s || null
}
