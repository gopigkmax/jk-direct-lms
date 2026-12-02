/**
 * SMART TOPICS "My analysis" — pure logic, ZERO I/O.
 *
 * Turns a student's record into one performance reading plus the numbers behind it:
 * attendance (days finished vs days that have come), how they score on the daily quick
 * checks, their exam percentages, and how often they save their own notes.
 *
 * "Missed" means the day's date has passed (it is before today) and it is still not finished.
 * Today never counts as missed — there is still time.
 */

import type { ExamKind } from './schedule'
import { PROGRAMME_DAYS, examSlots, examState } from './schedule'

export interface AnalysisDay {
  dayNumber: number
  done: boolean
  /** Quick-check score, null if never attempted. */
  score: number | null
  total: number | null
  studySeconds: number | null
  notesSaved: boolean
}

export interface AnalysisExam {
  dayNumber: number
  kind: ExamKind
  state: 'locked' | 'open' | 'taken' | 'missed'
  attempt: { score: number; total: number } | null
}

export type ConsistencyMark = 'done' | 'missed' | 'today'

export interface ExamPoint {
  dayNumber: number
  kind: ExamKind
  state: 'open' | 'taken' | 'missed'
  /** 0–100 when taken, else null. */
  pct: number | null
}

export type PerformanceBand = 'excellent' | 'on-track' | 'needs-attention' | 'falling-behind'

export interface Analysis {
  /** Days whose date has come, today included (0 before day 1). */
  elapsed: number
  attended: number
  missed: number
  /** The missed day numbers, oldest first (date passed, never saved). */
  missedDays: number[]
  /** Finished ÷ elapsed, 0–100; null before day 1. */
  attendancePct: number | null
  /** Right answers ÷ questions over every quick check taken, 0–100; null if none. */
  quickCheckPct: number | null
  /** Finished days with the student's own notes saved. */
  notesSaved: number
  /** Saved-notes days ÷ finished days, 0–100; null if nothing finished. */
  notesPct: number | null
  /** Mean time to finish a day, in seconds; null if none timed. */
  avgStudySeconds: number | null
  /** Every exam that has opened, in order. */
  exams: ExamPoint[]
  /** Mean of taken exams, missed ones counting as 0; null if none has closed or been taken. */
  examPct: number | null
  /** Change from the exam before the last one taken, in points; null with fewer than two. */
  examTrend: number | null
  /** The last (up to) 14 days that have come, oldest first. */
  recent: { dayNumber: number; mark: ConsistencyMark }[]
  /** One 0–100 reading; null before day 1. */
  score: number | null
  band: PerformanceBand | null
}

/** How much each part counts. Parts with no data yet are left out and the rest re-weighted. */
export const WEIGHTS = { attendance: 0.4, quickCheck: 0.2, exams: 0.3, notes: 0.1 } as const

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0)

export function bandFor(score: number): PerformanceBand {
  if (score >= 85) return 'excellent'
  if (score >= 70) return 'on-track'
  if (score >= 50) return 'needs-attention'
  return 'falling-behind'
}

export function analyse({ currentDay, days, exams }: { currentDay: number; days: AnalysisDay[]; exams: AnalysisExam[] }): Analysis {
  const elapsed = Math.max(0, Math.min(currentDay, PROGRAMME_DAYS))
  const byDay = new Map(days.map((d) => [d.dayNumber, d]))
  const isDone = (n: number) => byDay.get(n)?.done ?? false

  let attended = 0
  const missedList: number[] = []
  for (let n = 1; n <= elapsed; n++) {
    if (isDone(n)) attended++
    else if (n < currentDay) missedList.push(n)
  }
  // A day finished ahead of the calendar still counts as attended.
  for (const d of days) if (d.done && d.dayNumber > elapsed) attended++

  const finished = days.filter((d) => d.done)
  const checked = days.filter((d) => d.score !== null && d.total !== null && d.total > 0)
  const right = checked.reduce((s, d) => s + (d.score ?? 0), 0)
  const asked = checked.reduce((s, d) => s + (d.total ?? 0), 0)
  const timed = finished.filter((d) => d.studySeconds !== null)
  const notesSaved = finished.filter((d) => d.notesSaved).length

  const points: ExamPoint[] = exams
    .filter((e) => e.state !== 'locked')
    .sort((a, b) => a.dayNumber - b.dayNumber)
    .map((e) => ({
      dayNumber: e.dayNumber,
      kind: e.kind,
      state: e.state as ExamPoint['state'],
      pct: e.state === 'taken' && e.attempt ? pct(e.attempt.score, e.attempt.total) : null,
    }))
  const counted = points.filter((p) => p.state !== 'open').map((p) => p.pct ?? 0)
  const taken = points.filter((p) => p.pct !== null).map((p) => p.pct as number)

  const attendancePct = elapsed > 0 ? Math.min(100, pct(attended, elapsed)) : null
  const quickCheckPct = asked > 0 ? pct(right, asked) : null
  const examPct = counted.length > 0 ? Math.round(counted.reduce((s, x) => s + x, 0) / counted.length) : null
  const notesPct = finished.length > 0 ? pct(notesSaved, finished.length) : null

  const parts: [number | null, number][] = [
    [attendancePct, WEIGHTS.attendance],
    [quickCheckPct, WEIGHTS.quickCheck],
    [examPct, WEIGHTS.exams],
    [notesPct, WEIGHTS.notes],
  ]
  const present = parts.filter((p): p is [number, number] => p[0] !== null)
  const weight = present.reduce((s, [, w]) => s + w, 0)
  const score = elapsed > 0 && weight > 0 ? Math.round(present.reduce((s, [v, w]) => s + v * w, 0) / weight) : null

  const recent: Analysis['recent'] = []
  for (let n = Math.max(1, elapsed - 13); n <= elapsed; n++) {
    recent.push({ dayNumber: n, mark: isDone(n) ? 'done' : n < currentDay ? 'missed' : 'today' })
  }

  return {
    elapsed,
    attended,
    missed: missedList.length,
    missedDays: missedList,
    attendancePct,
    quickCheckPct,
    notesSaved,
    notesPct,
    avgStudySeconds: timed.length > 0 ? Math.round(timed.reduce((s, d) => s + (d.studySeconds ?? 0), 0) / timed.length) : null,
    exams: points,
    examPct,
    examTrend: taken.length >= 2 ? taken[taken.length - 1] - taken[taken.length - 2] : null,
    recent,
    score,
    band: score === null ? null : bandFor(score),
  }
}

export interface AnalysisInput {
  currentDay: number
  days: AnalysisDay[]
  exams: AnalysisExam[]
}

/**
 * One student's raw rows → the input `analyse` reads. `examDays` are the exam slots the programme
 * actually has (an exam not set up yet is left out).
 */
export function analysisInputFor(raw: {
  currentDay: number
  readDays: number[]
  checks: { dayNumber: number; score: number; total: number; passed: boolean; studySeconds: number | null }[]
  attempts: { dayNumber: number; score: number; total: number }[]
  uploadDays: number[]
  examDays: number[]
}): AnalysisInput {
  const done = new Set([...raw.readDays, ...raw.checks.filter((c) => c.passed).map((c) => c.dayNumber)])
  const check = new Map(raw.checks.map((c) => [c.dayNumber, c]))
  const notes = new Set(raw.uploadDays)
  const attempt = new Map(raw.attempts.map((a) => [a.dayNumber, a]))
  const haveExam = new Set(raw.examDays)
  return {
    currentDay: raw.currentDay,
    days: Array.from({ length: PROGRAMME_DAYS }, (_, i) => {
      const n = i + 1
      const c = check.get(n)
      return { dayNumber: n, done: done.has(n), score: c?.score ?? null, total: c?.total ?? null, studySeconds: c?.studySeconds ?? null, notesSaved: notes.has(n) }
    }),
    exams: examSlots()
      .filter((s) => haveExam.has(s.dayNumber))
      .map((s) => {
        const a = attempt.get(s.dayNumber)
        return { dayNumber: s.dayNumber, kind: s.kind, state: examState(s, raw.currentDay, Boolean(a)), attempt: a ? { score: a.score, total: a.total } : null }
      }),
  }
}
