import { describe, expect, it } from 'vitest'
import type { Analysis, ConsistencyMark, PerformanceBand } from './analysis'
import { CHART_DAYS, classParts, classSummary, examAverages, hardestDays, roster } from './class-summary'

/** A student whose last days read like `marks` ("d" done, "m" missed, "t" today not yet done), oldest first. */
function student(name: string, marks: string, score: number | null, band: PerformanceBand | null, attendancePct: number | null = 80) {
  const map: Record<string, ConsistencyMark> = { d: 'done', m: 'missed', t: 'today' }
  const recent = [...marks].map((c, i) => ({ dayNumber: i + 1, mark: map[c] }))
  const analysis = { elapsed: marks.length, recent, score, band, attendancePct } as unknown as Analysis
  return { name, analysis }
}

describe('class summary', () => {
  const anu = student('Anu', 'ddddddddddd', 92, 'excellent', 100)
  const binu = student('Binu', 'ddmdddt', 74, 'on-track', 83)
  const chitra = student('Chitra', 'dmmdmmm', 38, 'falling-behind', 29)
  const dev = student('Dev', '', null, null, null) // not started

  it('counts today, regulars and who needs attention', () => {
    const s = classSummary([anu, binu, chitra, dev])
    expect(s.started).toBe(3)
    expect(s.doneToday).toBe(1) // Anu; Binu has not finished today yet, Chitra missed it
    expect(s.regular).toBe(2) // Anu 7/7, Binu 5/7 (today not counted against)
    expect(s.needsAttention).toBe(1)
    expect(s.slipping.map((p) => p.name)).toEqual(['Chitra'])
  })

  it('averages and ranks', () => {
    const s = classSummary([anu, binu, chitra, dev])
    expect(s.avgAttendance).toBe(71)
    expect(s.avgScore).toBe(68)
    expect(s.top.map((p) => p.name)).toEqual(['Anu', 'Binu', 'Chitra'])
    expect(s.bands).toEqual({ excellent: 1, 'on-track': 1, 'needs-attention': 0, 'falling-behind': 1 })
  })

  it('lines the activity chart up by date, today last', () => {
    const s = classSummary([anu, binu, chitra])
    expect(s.activity).toHaveLength(CHART_DAYS)
    expect(s.activity.at(-1)).toBe(1) // only Anu done today
    expect(s.activity.at(-2)).toBe(2) // yesterday: Anu, Binu (Chitra missed)
    expect(s.activity[0]).toBe(0) // nobody's record reaches 14 days back
  })

  it('is calm with nobody enrolled', () => {
    expect(classSummary([])).toMatchObject({ started: 0, doneToday: 0, avgScore: null, top: [] })
  })
})

describe('student roster', () => {
  const all = [student('Dev', '', null, null), student('Anu', 'ddddddd', 92, 'excellent'), student('Chitra', 'dmmdmmm', 38, 'falling-behind')]

  it('puts the lowest score first and those with no reading last', () => {
    expect(roster(all).map((s) => s.name)).toEqual(['Chitra', 'Anu', 'Dev'])
  })

  it('filters by the same rules as the class figures, and searches by name', () => {
    expect(roster(all, 'attention').map((s) => s.name)).toEqual(['Chitra'])
    expect(roster(all, 'regular').map((s) => s.name)).toEqual(['Anu'])
    expect(roster(all, 'all', ' an ').map((s) => s.name)).toEqual(['Anu'])
  })
})

describe('class parts and exam averages', () => {
  const withExams = (name: string, pct: number | null) => {
    const s = student(name, 'dd', 80, 'on-track', 90)
    return { ...s, analysis: { ...s.analysis, quickCheckPct: pct, examPct: pct, notesPct: null, exams: [{ dayNumber: 5, kind: 'window' as const, state: pct === null ? ('open' as const) : ('taken' as const), pct }] } }
  }

  it('averages each part over the students who have it', () => {
    expect(classParts([withExams('A', 60), withExams('B', 90), withExams('C', null)])).toEqual({ attendance: 90, quickCheck: 75, exams: 75, notes: null })
  })

  it('averages each exam over those who sat it, out of those it opened for', () => {
    expect(examAverages([withExams('A', 60), withExams('B', 90), withExams('C', null)])).toEqual([{ dayNumber: 5, kind: 'window', average: 75, sat: 2, of: 3, top: 'B' }])
  })
})

describe('topics to revisit', () => {
  const day = (dayNumber: number, score: number) => ({ dayNumber, score, total: 10 })

  it('lists the days with the lowest quiz average first, skipping days without a score', () => {
    const students = [{ log: [day(1, 9), day(2, 4), { dayNumber: 3, score: null, total: null }] }, { log: [day(1, 7), day(2, 6)] }, {}]
    expect(hardestDays(students)).toEqual([
      { dayNumber: 2, average: 50, saved: 2 },
      { dayNumber: 1, average: 80, saved: 2 },
    ])
    expect(hardestDays(students, 1)).toHaveLength(1)
  })
})
