/**
 * SMART TOPICS class summary — pure logic, ZERO I/O.
 *
 * The director's view of a whole programme, built from each student's analysis (domain/analysis):
 * who finished their day today, who studies regularly, who is slipping, the class averages, a
 * 14-day activity chart, and the best performers.
 *
 * Students join on different dates, so "today" is each student's own current day. Each analysis
 * keeps the last 14 days that have come, oldest first, ending with that student's today — so the
 * n-th entry from the end is "n days ago" for everyone, and the class chart lines up by date.
 */

import type { Analysis, PerformanceBand } from './analysis'

/** Done on at least this many of the last 7 days = a regular. */
export const REGULAR_OF_7 = 5
/** Missed at least this many of the last 7 days = needs attention (as does a "falling behind" band). */
export const SLIPPING_OF_7 = 3
export const CHART_DAYS = 14

export interface ClassStudent {
  name: string
  analysis: Analysis
}

export interface Performer {
  name: string
  score: number
  band: PerformanceBand
  attendancePct: number | null
}

export interface ClassSummary {
  /** Students who have reached day 1. */
  started: number
  /** …of whom finished today's day already. */
  doneToday: number
  regular: number
  needsAttention: number
  /** Means over started students, 0–100, or null if nobody has data. */
  avgAttendance: number | null
  avgScore: number | null
  bands: Record<PerformanceBand, number>
  /** Students who finished their day, per day, oldest first; the last is today. */
  activity: number[]
  top: Performer[]
  /** Lowest scores among those who need attention, worst first. */
  slipping: Performer[]
}

const mean = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null)

/** Done on enough of the last 7 days (today counts only once done). */
export function isRegular(a: Analysis): boolean {
  const week = a.recent.slice(-7)
  return a.elapsed > 0 && week.filter((r) => r.mark === 'done').length >= Math.min(REGULAR_OF_7, week.length)
}

/** Missed too many of the last 7 days, or the whole reading is "falling behind". */
export function isSlipping(a: Analysis): boolean {
  const missed = a.recent.slice(-7).filter((r) => r.mark === 'missed').length
  return a.elapsed > 0 && (missed >= SLIPPING_OF_7 || a.band === 'falling-behind')
}

export type RosterFilter = 'all' | 'attention' | 'regular'

/** The director's student list: filtered and searched, lowest score first (no reading yet goes last). */
export function roster<T extends ClassStudent>(students: T[], filter: RosterFilter = 'all', query = ''): T[] {
  const q = query.trim().toLowerCase()
  const keep = filter === 'attention' ? isSlipping : filter === 'regular' ? isRegular : null
  return students
    .filter((s) => (!keep || keep(s.analysis)) && (!q || s.name.toLowerCase().includes(q)))
    .sort((a, b) => (a.analysis.score ?? 101) - (b.analysis.score ?? 101) || a.name.localeCompare(b.name))
}

export function classSummary(students: ClassStudent[], opts: { top?: number; slipping?: number } = {}): ClassSummary {
  const started = students.filter((s) => s.analysis.elapsed > 0)
  const bands: Record<PerformanceBand, number> = { excellent: 0, 'on-track': 0, 'needs-attention': 0, 'falling-behind': 0 }
  const activity = Array.from({ length: CHART_DAYS }, () => 0)
  let doneToday = 0
  let regular = 0
  const slippingRows: Performer[] = []

  for (const s of started) {
    const a = s.analysis
    const recent = a.recent
    const todayMark = recent.at(-1)?.mark
    if (todayMark === 'done') doneToday += 1
    if (isRegular(a)) regular += 1
    if (a.band) bands[a.band] += 1
    recent.forEach((r, i) => {
      const slot = CHART_DAYS - recent.length + i
      if (slot >= 0 && r.mark === 'done') activity[slot] += 1
    })
    if (isSlipping(a) && a.score !== null && a.band) {
      slippingRows.push({ name: s.name, score: a.score, band: a.band, attendancePct: a.attendancePct })
    }
  }

  const scored = started.filter((s) => s.analysis.score !== null && s.analysis.band !== null)
  const top = scored
    .map((s) => ({ name: s.name, score: s.analysis.score as number, band: s.analysis.band as PerformanceBand, attendancePct: s.analysis.attendancePct }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, opts.top ?? 5)

  return {
    started: started.length,
    doneToday,
    regular,
    needsAttention: slippingRows.length,
    avgAttendance: mean(started.flatMap((s) => (s.analysis.attendancePct !== null ? [s.analysis.attendancePct] : []))),
    avgScore: mean(scored.map((s) => s.analysis.score as number)),
    bands,
    activity,
    top,
    slipping: slippingRows.sort((a, b) => a.score - b.score).slice(0, opts.slipping ?? 3),
  }
}

export interface ClassParts {
  attendance: number | null
  quickCheck: number | null
  exams: number | null
  notes: number | null
}

/** The class mean of each part of the reading, over students who have started. */
export function classParts(students: ClassStudent[]): ClassParts {
  const started = students.filter((s) => s.analysis.elapsed > 0)
  const of = (pick: (a: Analysis) => number | null) => mean(started.flatMap((s) => pick(s.analysis) ?? []))
  return { attendance: of((a) => a.attendancePct), quickCheck: of((a) => a.quickCheckPct), exams: of((a) => a.examPct), notes: of((a) => a.notesPct) }
}

export interface ExamAverage {
  dayNumber: number
  kind: Analysis['exams'][number]['kind']
  /** Mean score of those who sat it, 0–100; null if nobody has. */
  average: number | null
  sat: number
  /** Students it has opened for. */
  of: number
  /** Who scored highest (the first by name on a tie); null if nobody sat it. */
  top: string | null
}

/** Each opened exam across the class, oldest first. */
export function examAverages(students: ClassStudent[]): ExamAverage[] {
  const byDay = new Map<number, { kind: ExamAverage['kind']; scores: number[]; of: number; best: { name: string; pct: number } | null }>()
  for (const s of students) {
    for (const e of s.analysis.exams) {
      const row = byDay.get(e.dayNumber) ?? { kind: e.kind, scores: [], of: 0, best: null }
      row.of += 1
      if (e.pct !== null) {
        row.scores.push(e.pct)
        if (!row.best || e.pct > row.best.pct || (e.pct === row.best.pct && s.name.localeCompare(row.best.name) < 0)) row.best = { name: s.name, pct: e.pct }
      }
      byDay.set(e.dayNumber, row)
    }
  }
  return [...byDay].sort(([a], [b]) => a - b).map(([dayNumber, r]) => ({ dayNumber, kind: r.kind, average: mean(r.scores), sat: r.scores.length, of: r.of, top: r.best?.name ?? null }))
}

export interface DayAverage {
  dayNumber: number
  /** Mean quiz score of those who saved it, 0–100. */
  average: number
  saved: number
}

/** The topics the class did worst on, by the quiz scores of the days they saved: lowest first. */
export function hardestDays(students: { log?: { dayNumber: number; score: number | null; total: number | null }[] }[], limit = 5): DayAverage[] {
  const byDay = new Map<number, number[]>()
  for (const s of students) {
    for (const d of s.log ?? []) {
      if (d.score === null || !d.total) continue
      byDay.set(d.dayNumber, [...(byDay.get(d.dayNumber) ?? []), (d.score / d.total) * 100])
    }
  }
  return [...byDay]
    .map(([dayNumber, scores]) => ({ dayNumber, average: mean(scores) as number, saved: scores.length }))
    .sort((a, b) => a.average - b.average || a.dayNumber - b.dayNumber)
    .slice(0, limit)
}
