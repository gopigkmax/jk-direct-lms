/**
 * ADVANCED TOPICS — pure logic, ZERO I/O.
 *
 * A permanent section beside Smart Topics: a strip on Home, one page of topics, and a timed multiple-choice
 * exam per topic (one counted attempt each, then practice). It has no end date; the director can hide it.
 */

export const COURSE_ID = 'main'
export const ADVANCED_TOPICS_NAME = 'Advanced Topics'
export const DEFAULT_TOPIC_MINUTES = 20
export const MAX_TOPIC_QUESTIONS = 500

export class AdvancedTopicsValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AdvancedTopicsValidationError'
  }
}
export class AdvancedTopicsNotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found`)
    this.name = 'AdvancedTopicsNotFoundError'
  }
}
export class AdvancedTopicsConflictError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AdvancedTopicsConflictError'
  }
}

export interface AdvancedSettings {
  /** Students can see it. */
  enabled: boolean
  /** The line under the name, on Home and on the page. */
  subtitle: string | null
}

/** Checks what the director changed in the settings. */
export function normalizeSettings(input: { enabled?: unknown; subtitle?: unknown }, current: AdvancedSettings): AdvancedSettings {
  const subtitle = input.subtitle === undefined ? current.subtitle : String(input.subtitle ?? '').trim() || null
  if (subtitle && subtitle.length > 160) throw new AdvancedTopicsValidationError('keep the line under the name to 160 characters')
  const enabled = input.enabled === undefined ? current.enabled : input.enabled === true
  return { enabled, subtitle }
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
  if (!Number.isInteger(n) || n < 1 || n > MAX_TOPIC_QUESTIONS) throw new AdvancedTopicsValidationError(`questions in the exam must be a whole number (1–${MAX_TOPIC_QUESTIONS})`)
  return n
}

export function normalizeTopic(input: { title?: unknown; durationMinutes?: unknown }): { title: string; durationMinutes: number } {
  const title = String(input.title ?? '').trim()
  if (!title || title.length > 120) throw new AdvancedTopicsValidationError('give the topic a name (up to 120 characters)')
  const raw = input.durationMinutes
  const minutes = raw === undefined || String(raw).trim() === '' ? DEFAULT_TOPIC_MINUTES : Number(raw)
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 300) throw new AdvancedTopicsValidationError('time limit must be a whole number (1–300)')
  return { title, durationMinutes: minutes }
}

/** Seconds spent on the exam screen, never more than the time limit. */
export function secondsTaken(activeSeconds: number, limitMinutes: number): number {
  return Math.min(limitMinutes * 60, Math.max(0, Math.round(activeSeconds)))
}

/** Time still to write: the limit less the seconds the exam screen has been open. */
export function secondsLeft(limitMinutes: number, activeSeconds: number): number {
  return Math.max(0, limitMinutes * 60 - activeSeconds)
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
  /** Marks and the most they could have got, over the topics they sat. */
  score: number
  total: number
  /** Marks as a percentage of everything they have sat. */
  percent: number
  /** Right answers out of those they answered. */
  accuracy: number
  correct: number
  wrong: number
  unanswered: number
  seconds: number
  topics: ResultRow[]
  /** Names of the topics they have not handed in. */
  missed: string[]
}

export const percentOf = (part: number, whole: number): number => (whole > 0 ? Math.max(0, Math.round((part / whole) * 100)) : 0)

/**
 * One line per student, the most marks first; students on the roster who have sat nothing come last.
 * `topics` are the exams that are open to take.
 */
export function summarizeResults(rows: readonly ResultRow[], roster: readonly { appUserId: string; name: string }[] = [], topics: readonly { id: string; title: string }[] = []): StudentResult[] {
  const by = new Map<string, { name: string; list: ResultRow[] }>(roster.map((s) => [s.appUserId, { name: s.name, list: [] }]))
  for (const r of rows) {
    const s = by.get(r.appUserId) ?? { name: r.name, list: [] }
    s.list.push(r)
    by.set(r.appUserId, s)
  }
  return [...by]
    .map(([appUserId, { name, list }]) => {
      const sum = (f: (r: ResultRow) => number) => list.reduce((n, r) => n + f(r), 0)
      const sat = new Set(list.map((r) => r.topicId))
      const score = Math.round(sum((r) => r.score) * 100) / 100
      const total = sum((r) => r.total)
      const correct = sum((r) => r.correct)
      const wrong = sum((r) => r.wrong)
      return {
        appUserId,
        name,
        score,
        total,
        percent: percentOf(score, total),
        accuracy: percentOf(correct, correct + wrong),
        correct,
        wrong,
        unanswered: Math.max(0, total - correct - wrong),
        seconds: sum((r) => r.seconds ?? 0),
        topics: [...list].sort((a, b) => a.at.getTime() - b.at.getTime()),
        missed: topics.filter((t) => !sat.has(t.id)).map((t) => t.title),
      }
    })
    .sort((a, b) => Number(b.topics.length > 0) - Number(a.topics.length > 0) || b.score - a.score || b.percent - a.percent || a.name.localeCompare(b.name))
}

/**
 * One student's marks topic by topic, in the course's order (null = not written), so every student's list
 * reads the same. An exam they wrote whose topic is no longer open comes last: its marks are in their total.
 */
export function topicMarks(s: Pick<StudentResult, 'topics'>, topics: readonly { id: string; title: string }[]): { topicId: string; title: string; result: ResultRow | null }[] {
  const by = new Map(s.topics.map((r) => [r.topicId, r]))
  const open = new Set(topics.map((t) => t.id))
  return [
    ...topics.map((t) => ({ topicId: t.id, title: t.title, result: by.get(t.id) ?? null })),
    ...s.topics.filter((r) => !open.has(r.topicId)).map((r) => ({ topicId: r.topicId, title: r.topic, result: r })),
  ]
}

/** The files a topic's questions came from, in the order they are asked ('' = typed in). */
export function filesOf(questions: readonly { sourceFile: string | null }[]): { name: string; questions: number }[] {
  const by = new Map<string, number>()
  for (const q of questions) by.set(q.sourceFile ?? '', (by.get(q.sourceFile ?? '') ?? 0) + 1)
  return [...by].map(([name, n]) => ({ name, questions: n }))
}

/** The question ids with each file's questions kept together, in the order of `files`. */
export function orderByFiles(questions: readonly { id: string; sourceFile: string | null }[], files: readonly string[]): string[] {
  const have = new Set(questions.map((q) => q.sourceFile ?? ''))
  if (files.length !== have.size || new Set(files).size !== files.length || files.some((f) => !have.has(f))) throw new AdvancedTopicsValidationError('the files have changed: reload the page')
  return files.flatMap((f) => questions.filter((q) => (q.sourceFile ?? '') === f).map((q) => q.id))
}

/** 95 → "1m 35s". */
export function durationLabel(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m ${s % 60}s` : `${s}s`
}
