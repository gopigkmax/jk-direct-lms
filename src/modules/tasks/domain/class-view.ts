import { daysBetween, type TaskStatus } from './task'

/**
 * How a teacher looks at one task's class: which bucket each student is in, the filter tabs over
 * them, the order to check papers in, and how exam scores spread. Pure: the page passes the rows.
 */

/** The buckets a student can be in, for one task. */
export type ClassBucket = 'to_check' | 'checked' | 'redo' | 'not_yet'

export function bucketOf(s: TaskStatus): ClassBucket {
  if (s === 'submitted' || s === 'late') return 'to_check'
  if (s === 'done') return 'checked'
  if (s === 'redo') return 'redo'
  return 'not_yet'
}

export const CLASS_FILTERS = ['all', 'to_check', 'checked', 'redo', 'not_yet'] as const
export type ClassFilter = (typeof CLASS_FILTERS)[number]

export function parseClassFilter(v: string | undefined): ClassFilter {
  return (CLASS_FILTERS as readonly string[]).includes(v ?? '') ? (v as ClassFilter) : 'all'
}

export function classCounts(statuses: TaskStatus[]): Record<ClassFilter, number> {
  const c: Record<ClassFilter, number> = { all: statuses.length, to_check: 0, checked: 0, redo: 0, not_yet: 0 }
  for (const s of statuses) c[bucketOf(s)]++
  return c
}

export function matchesFilter(s: TaskStatus, f: ClassFilter): boolean {
  return f === 'all' || bucketOf(s) === f
}

/**
 * The paper to open after this one: the next student (in list order) whose paper waits to be
 * checked, wrapping round to the start; null when nothing else waits.
 */
export function nextToCheck<T extends { id: string; status: TaskStatus }>(rows: T[], currentId: string | null): T | null {
  const start = currentId ? rows.findIndex((r) => r.id === currentId) : -1
  for (let i = 1; i <= rows.length; i++) {
    const r = rows[(start + i + rows.length) % rows.length]
    if (r.id !== currentId && bucketOf(r.status) === 'to_check') return r
  }
  return null
}

/** Exam scores in five bands of 20%, lowest first, for a small histogram. */
export function scoreBands(percents: number[]): number[] {
  const bands = [0, 0, 0, 0, 0]
  for (const p of percents) bands[Math.min(4, Math.max(0, Math.floor(p / 20)))]++
  return bands
}

/**
 * Where today sits between a task's opening and due day, 0..1 (clamped), and the days left until
 * it is due (negative once past).
 */
export function dateProgress(opensOn: string, dueOn: string, today: string): { fraction: number; daysLeft: number } {
  const span = Math.max(1, daysBetween(opensOn, dueOn))
  const fraction = Math.min(1, Math.max(0, daysBetween(opensOn, today) / span))
  return { fraction, daysLeft: daysBetween(today, dueOn) }
}
