/**
 * Student points: one number for how well someone is doing across the app, for the leaderboard on
 * Progress. Pure, no I/O. Points reward finishing work and doing it well:
 *
 *   Smart Topics  10 a finished day · up to 5 more a day for quick-check accuracy
 *                 up to 20 an exam by its score (40 for a mega or final exam)
 *   Tasks         10 a task handed in on time · 5 handed in late · up to 20 a weekly exam by score
 */

export const POINTS = {
  day: 10,
  quickCheck: 5,
  exam: 20,
  bigExam: 40,
  task: 10,
  lateTask: 5,
  taskExam: 20,
} as const

export interface SmartRecord {
  daysDone: number
  /** Right answers ÷ questions over every quick check, 0–100; null if none taken. */
  quickCheckPct: number | null
  exams: { kind: 'window' | 'mega' | 'final'; pct: number | null }[]
}

export interface TaskRecord {
  onTime: number
  late: number
  /** Weekly exam scores, 0–100 each. */
  examPcts: number[]
}

export interface PointsInput {
  id: string
  name: string
  smart: SmartRecord | null
  tasks: TaskRecord | null
}

export interface PointsRow {
  id: string
  name: string
  rank: number
  total: number
  smart: number
  tasks: number
  daysDone: number
  tasksDone: number
}

const clampPct = (p: number) => Math.min(100, Math.max(0, p))

export function smartPoints(s: SmartRecord | null): number {
  if (!s) return 0
  const days = s.daysDone * POINTS.day
  const accuracy = s.quickCheckPct === null ? 0 : s.daysDone * POINTS.quickCheck * (clampPct(s.quickCheckPct) / 100)
  const exams = s.exams.reduce((n, e) => n + (e.pct === null ? 0 : (clampPct(e.pct) / 100) * (e.kind === 'window' ? POINTS.exam : POINTS.bigExam)), 0)
  return Math.round(days + accuracy + exams)
}

export function taskPoints(t: TaskRecord | null): number {
  if (!t) return 0
  const handedIn = t.onTime * POINTS.task + t.late * POINTS.lateTask
  const exams = t.examPcts.reduce((n, p) => n + (clampPct(p) / 100) * POINTS.taskExam, 0)
  return Math.round(handedIn + exams)
}

/**
 * Everyone's points, best first. Ties share a rank and the next rank skips (1, 1, 3); equal points
 * are listed by name.
 */
export function rankByPoints(people: readonly PointsInput[]): PointsRow[] {
  const rows = people.map((p) => {
    const smart = smartPoints(p.smart)
    const tasks = taskPoints(p.tasks)
    return {
      id: p.id,
      name: p.name,
      rank: 0,
      total: smart + tasks,
      smart,
      tasks,
      daysDone: p.smart?.daysDone ?? 0,
      tasksDone: (p.tasks?.onTime ?? 0) + (p.tasks?.late ?? 0),
    }
  })
  rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
  rows.forEach((r, i) => {
    r.rank = i > 0 && rows[i - 1].total === r.total ? rows[i - 1].rank : i + 1
  })
  return rows
}
