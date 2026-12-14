/**
 * Student points: one number for how well someone is doing across the app, for the leaderboard on
 * Progress. Pure, no I/O. Points reward finishing work and doing it well:
 *
 *   Smart Topics  the programme's own points for every saved day (10 + 3 a right answer − 1 a wrong one
 *                 + a gold/silver/bronze speed bonus, see mentorship/domain/gamification) and shared notes
 *                 up to 20 an exam by its score (40 for a mega or final exam)
 *   Tasks         10 a task handed in on time · 5 handed in late · up to 20 a weekly exam by score
 */
import { rankMove, type RankMove } from '@/modules/mentorship/domain/gamification'

export const POINTS = {
  exam: 20,
  bigExam: 40,
  task: 10,
  lateTask: 5,
  taskExam: 20,
} as const

export interface SmartRecord {
  daysDone: number
  /** The programme's points for saved days and shared notes (computed by the mentorship module). */
  dayPoints: number
  /** Days in a row with a saved day (a fire shows from 5). */
  streak: number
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
  /** Which way the rank went since yesterday (see withMoves). */
  move?: RankMove
  /** Smart Topics days in a row (a fire shows next to the name from 5). */
  streak: number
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
  const exams = s.exams.reduce((n, e) => n + (e.pct === null ? 0 : (clampPct(e.pct) / 100) * (e.kind === 'window' ? POINTS.exam : POINTS.bigExam)), 0)
  return Math.round(Math.max(0, s.dayPoints) + exams)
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
      streak: p.smart?.streak ?? 0,
      tasksDone: (p.tasks?.onTime ?? 0) + (p.tasks?.late ?? 0),
    }
  })
  rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
  rows.forEach((r, i) => {
    r.rank = i > 0 && rows[i - 1].total === r.total ? rows[i - 1].rank : i + 1
  })
  return rows
}

/** Today's board with each row's movement against an earlier one. No arrows while nobody had points then. */
export function withMoves(now: readonly PointsRow[], before: readonly PointsRow[]): PointsRow[] {
  const ranks = new Map(before.some((r) => r.total > 0) ? before.map((r) => [r.id, r.rank]) : [])
  return now.map((r) => ({ ...r, move: rankMove(r.rank, ranks.get(r.id)) }))
}
