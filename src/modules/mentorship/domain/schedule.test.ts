import { describe, expect, it } from 'vitest'
import {
  addDays,
  dateOfDay,
  dayNumberOn,
  dayState,
  missedDays,
  unlockLimit,
  examSlots,
  examState,
  isDateString,
  journeyHeadline,
  nextExam,
  slotForDay,
  startDateFor,
  windowDaysLeft,
} from './schedule'

describe('schedule', () => {
  it('has an exam every 5th day: windows, megas at 25/50/75, a final at 90', () => {
    const slots = examSlots()
    expect(slots).toHaveLength(18)
    expect(slots.map((s) => s.dayNumber)).toEqual(Array.from({ length: 18 }, (_, i) => (i + 1) * 5))
    expect(slots.filter((s) => s.kind === 'mega').map((s) => s.dayNumber)).toEqual([25, 50, 75])
    expect(slots.filter((s) => s.kind === 'final').map((s) => s.dayNumber)).toEqual([90])
    expect(slotForDay(10)).toMatchObject({ kind: 'window', coversFrom: 6, coversTo: 10, minutes: null })
    expect(slotForDay(50)).toMatchObject({ kind: 'mega', coversFrom: 1, coversTo: 50, minutes: 90 })
    expect(slotForDay(90)).toMatchObject({ kind: 'final', coversFrom: 1, coversTo: 90 })
  })

  it('starts Day 1 the day AFTER joining', () => {
    expect(startDateFor('2026-11-23')).toBe('2026-11-24')
    expect(startDateFor('2026-12-31')).toBe('2027-01-01')
    expect(dayNumberOn('2026-11-24', '2026-11-23')).toBe(0) // joined today: Day 1 is tomorrow
    expect(dayNumberOn('2026-11-24', '2026-11-24')).toBe(1)
    expect(dayNumberOn('2026-11-24', '2027-02-21')).toBe(90)
    expect(dateOfDay('2026-11-24', 5)).toBe('2026-11-28')
  })

  it('does date maths across month and leap boundaries', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(isDateString('2026-02-30')).toBe(false)
    expect(isDateString('2026-02-28')).toBe(true)
  })

  it('opens an exam on its day, closes it after its window, and remembers attempts', () => {
    const w = slotForDay(5)! // window: 3 days
    expect(examState(w, 4, false)).toBe('locked')
    expect(examState(w, 5, false)).toBe('open')
    expect(examState(w, 7, false)).toBe('open')
    expect(examState(w, 8, false)).toBe('missed')
    expect(examState(w, 8, true)).toBe('taken')
    expect(windowDaysLeft(w, 5)).toBe(3)
    expect(windowDaysLeft(w, 7)).toBe(1)
  })

  it('finds the next exam still ahead or open', () => {
    expect(nextExam(3, new Set())?.slot.dayNumber).toBe(5)
    expect(nextExam(6, new Set([5]))?.slot.dayNumber).toBe(10)
    expect(nextExam(12, new Set())?.slot.dayNumber).toBe(10) // still open, not taken
    expect(nextExam(20, new Set())?.slot.dayNumber).toBe(20) // 5, 10, 15 missed; 20 open
  })

  it('marks days locked / today / read / behind', () => {
    const read = new Set([1, 2])
    expect(dayState(3, 3, read)).toBe('today')
    expect(dayState(2, 3, read)).toBe('read')
    expect(dayState(9, 3, read)).toBe('locked')
    // missed days don't hold anything back: today is still today's chapter, earlier unsaved ones are behind
    expect(dayState(4, 4, new Set())).toBe('today')
    expect(dayState(1, 4, new Set())).toBe('behind')
    expect(dayState(5, 4, new Set())).toBe('locked')
    expect(dayState(90, 95, new Set())).toBe('behind') // after the 90 days, nothing is "today"
  })

  it('opens every day whose date has come, saved or not', () => {
    expect(unlockLimit(7)).toBe(7)
    expect(unlockLimit(0)).toBe(0)
    expect(unlockLimit(120)).toBe(90)
  })

  it('counts missed days: date passed and never saved, today excluded', () => {
    expect(missedDays(1, new Set())).toEqual([])
    expect(missedDays(5, new Set([1, 3]))).toEqual([2, 4])
    expect(missedDays(95, new Set(Array.from({ length: 89 }, (_, i) => i + 1)))).toEqual([90])
  })

  it('words the headline', () => {
    expect(journeyHeadline(0)).toBe('Your Day 1 starts tomorrow')
    expect(journeyHeadline(-1)).toBe('Your Day 1 starts in 2 days')
    expect(journeyHeadline(23)).toBe('Day 23 of 90')
    expect(journeyHeadline(91)).toBe('The 90 days are complete')
  })
})

describe('exam question targets', () => {
  it('asks for more questions on bigger exams', async () => {
    const { examQuestionTarget } = await import('./schedule')
    expect([examQuestionTarget('window'), examQuestionTarget('mega'), examQuestionTarget('final')]).toEqual([25, 100, 100])
  })
})
