import { describe, expect, it } from 'vitest'
import { rankByPoints, withMoves, smartPoints, taskPoints } from './points'

describe('smartPoints', () => {
  it('is zero with no record', () => {
    expect(smartPoints(null)).toBe(0)
  })

  it("counts the programme's own points for saved days", () => {
    expect(smartPoints({ daysDone: 4, dayPoints: 120, streak: 4, exams: [] })).toBe(120)
  })

  it('scores exams by result, big exams double, untaken ones nothing', () => {
    const exams = [
      { kind: 'window' as const, pct: 50 },
      { kind: 'mega' as const, pct: 100 },
      { kind: 'window' as const, pct: null },
    ]
    expect(smartPoints({ daysDone: 0, dayPoints: 0, streak: 0, exams })).toBe(10 + 40)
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
  const person = (id: string, name: string, days: number, tasks: number) => ({ id, name, smart: { daysDone: days, dayPoints: days * 10, streak: days, exams: [] }, tasks: { onTime: tasks, late: 0, examPcts: [] } })

  it('orders by total and adds up both parts', () => {
    const rows = rankByPoints([person('a', 'Anu', 1, 0), person('b', 'Biju', 2, 3)])
    expect(rows.map((r) => r.id)).toEqual(['b', 'a'])
    expect(rows[0]).toMatchObject({ rank: 1, total: 50, smart: 20, tasks: 30, daysDone: 2, tasksDone: 3, streak: 2 })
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

describe('withMoves', () => {
  const row = (id: string, total: number, rank: number) => ({ id, name: id, total, rank, smart: total, tasks: 0, daysDone: 0, tasksDone: 0, streak: 0 })

  it('marks who climbed and who slipped since the earlier board', () => {
    const out = withMoves([row('b', 30, 1), row('a', 20, 2), row('c', 5, 3)], [row('a', 20, 1), row('b', 10, 2), row('c', 5, 3)])
    expect(out.map((r) => r.move)).toEqual(['up', 'down', null])
  })

  it('shows no arrows when nobody had points then', () => {
    expect(withMoves([row('b', 30, 1), row('a', 0, 2)], [row('a', 0, 1), row('b', 0, 1)]).map((r) => r.move)).toEqual([null, null])
  })
})
