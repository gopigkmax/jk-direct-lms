import { describe, expect, it } from 'vitest'
import { analyse, analysisInputFor, bandFor, type AnalysisDay, type AnalysisExam } from './analysis'

const day = (dayNumber: number, over: Partial<AnalysisDay> = {}): AnalysisDay => ({
  dayNumber,
  done: true,
  score: 4,
  total: 5,
  studySeconds: 600,
  notesSaved: false,
  ...over,
})

describe('analyse', () => {
  it('reads nothing before day 1', () => {
    const a = analyse({ currentDay: 0, days: [], exams: [] })
    expect(a).toMatchObject({ elapsed: 0, attended: 0, missed: 0, attendancePct: null, score: null, band: null, recent: [] })
  })

  it('counts past unfinished days as missed, but never today', () => {
    const a = analyse({ currentDay: 4, days: [day(1), day(2, { done: false, score: null, total: null, studySeconds: null })], exams: [] })
    expect(a.attended).toBe(1)
    expect(a.missed).toBe(2) // days 2 and 3; day 4 is today
    expect(a.attendancePct).toBe(25)
    expect(a.recent.map((r) => r.mark)).toEqual(['done', 'missed', 'missed', 'today'])
  })

  it('averages quick checks over every question asked and study time over finished days', () => {
    const a = analyse({ currentDay: 2, days: [day(1, { score: 5, total: 5, studySeconds: 300 }), day(2, { score: 3, total: 5, studySeconds: 900, notesSaved: true })], exams: [] })
    expect(a.quickCheckPct).toBe(80)
    expect(a.avgStudySeconds).toBe(600)
    expect(a.notesSaved).toBe(1)
    expect(a.notesPct).toBe(50)
  })

  it('lists opened exams, counts a missed one as 0 in the average, and reports the trend', () => {
    const exams: AnalysisExam[] = [
      { dayNumber: 5, kind: 'window', state: 'taken', attempt: { score: 6, total: 10 } },
      { dayNumber: 10, kind: 'window', state: 'missed', attempt: null },
      { dayNumber: 15, kind: 'window', state: 'taken', attempt: { score: 9, total: 10 } },
      { dayNumber: 20, kind: 'window', state: 'open', attempt: null },
      { dayNumber: 25, kind: 'mega', state: 'locked', attempt: null },
    ]
    const a = analyse({ currentDay: 20, days: [], exams })
    expect(a.exams.map((e) => [e.dayNumber, e.pct])).toEqual([
      [5, 60],
      [10, null],
      [15, 90],
      [20, null],
    ])
    expect(a.examPct).toBe(50) // (60 + 0 + 90) / 3 — the open one is not counted yet
    expect(a.examTrend).toBe(30)
  })

  it('weights the parts that have data and bands the result', () => {
    // all ten days finished, every check perfect, notes on every day, no exams yet
    const days = Array.from({ length: 10 }, (_, i) => day(i + 1, { score: 5, total: 5, notesSaved: true }))
    const a = analyse({ currentDay: 10, days, exams: [] })
    expect(a.score).toBe(100)
    expect(a.band).toBe('excellent')
  })

  it('keeps only the last 14 days in the consistency row', () => {
    const a = analyse({ currentDay: 30, days: [], exams: [] })
    expect(a.recent).toHaveLength(14)
    expect(a.recent[0].dayNumber).toBe(17)
  })

  it('bands at 85 / 70 / 50', () => {
    expect([bandFor(85), bandFor(84), bandFor(70), bandFor(69), bandFor(50), bandFor(49)]).toEqual(['excellent', 'on-track', 'on-track', 'needs-attention', 'needs-attention', 'falling-behind'])
  })
})

describe('analysisInputFor', () => {
  it('marks read or passed days done, carries check scores and notes, and keeps only set-up exams', () => {
    const input = analysisInputFor({
      currentDay: 6,
      readDays: [1],
      checks: [{ dayNumber: 2, score: 4, total: 5, passed: true, studySeconds: 120 }],
      attempts: [{ dayNumber: 5, score: 7, total: 10 }],
      uploadDays: [2],
      examDays: [5, 10],
    })
    expect(input.days.filter((d) => d.done).map((d) => d.dayNumber)).toEqual([1, 2])
    expect(input.days[1]).toMatchObject({ score: 4, total: 5, studySeconds: 120, notesSaved: true })
    expect(input.exams.map((e) => [e.dayNumber, e.state])).toEqual([
      [5, 'taken'],
      [10, 'locked'],
    ])
  })
})
