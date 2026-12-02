import { describe, expect, it } from 'vitest'
import { rankByPoints, smartPoints, taskPoints } from './points'

describe('smartPoints', () => {
  it('is zero with no record', () => {
    expect(smartPoints(null)).toBe(0)
  })

  it('gives 10 a finished day and up to 5 more for quick-check accuracy', () => {
    expect(smartPoints({ daysDone: 4, quickCheckPct: null, exams: [] })).toBe(40)
    expect(smartPoints({ daysDone: 4, quickCheckPct: 100, exams: [] })).toBe(60)
    expect(smartPoints({ daysDone: 4, quickCheckPct: 50, exams: [] })).toBe(50)
  })

  it('scores exams by result, big exams double, untaken ones nothing', () => {
    const exams = [
      { kind: 'window' as const, pct: 50 },
      { kind: 'mega' as const, pct: 100 },
      { kind: 'window' as const, pct: null },
    ]
    expect(smartPoints({ daysDone: 0, quickCheckPct: null, exams })).toBe(10 + 40)
  })
})

describe('taskPoints', () => {
  it('rewards on-time work over late work, plus weekly exam scores', () => {
    expect(taskPoints(null)).toBe(0)
    expect(taskPoints({ onTime: 3, late: 2, examPcts: [] })).toBe(40)
    expect(taskPoints({ onTime: 0, late: 0, examPcts: [100, 50] })).toBe(30)
  })

  it('keeps scores inside 0–100', () => {
    expect(taskPoints({ onTime: 0, late: 0, examPcts: [150, -20] })).toBe(20)
  })
})

describe('rankByPoints', () => {
  const person = (id: string, name: string, days: number, tasks: number) => ({ id, name, smart: { daysDone: days, quickCheckPct: null, exams: [] }, tasks: { onTime: tasks, late: 0, examPcts: [] } })

  it('orders by total and adds up both parts', () => {
    const rows = rankByPoints([person('a', 'Anu', 1, 0), person('b', 'Biju', 2, 3)])
    expect(rows.map((r) => r.id)).toEqual(['b', 'a'])
    expect(rows[0]).toMatchObject({ rank: 1, total: 50, smart: 20, tasks: 30, daysDone: 2, tasksDone: 3 })
  })

  it('shares a rank on a tie and skips the next one, ties listed by name', () => {
    const rows = rankByPoints([person('c', 'Chitra', 1, 0), person('a', 'Anu', 2, 0), person('b', 'Biju', 2, 0)])
    expect(rows.map((r) => [r.name, r.rank])).toEqual([
      ['Anu', 1],
      ['Biju', 1],
      ['Chitra', 3],
    ])
  })

  it('ranks people with no records last, with zero points', () => {
    const rows = rankByPoints([{ id: 'z', name: 'Zara', smart: null, tasks: null }, person('a', 'Anu', 1, 0)])
    expect(rows.at(-1)).toMatchObject({ id: 'z', total: 0, rank: 2 })
  })
})
