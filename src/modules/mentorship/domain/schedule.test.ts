import { describe, expect, it } from 'vitest'
import {
  addDays,
  dateOfDay,
  dayNumberOn,
  dayState,
  firstUnfinishedDay,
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
    expect(slotForDay(10)).toMatchObject({ kind: 'window', coversFrom: 6, coversTo: 10 })
    expect(slotForDay(50)).toMatchObject({ kind: 'mega', coversFrom: 26, coversTo: 50 })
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
    // behind: the oldest unsaved day is the one to do; later days stay locked until it is saved
    expect(dayState(1, 4, new Set())).toBe('today')
    expect(dayState(2, 4, new Set())).toBe('locked')
    expect(dayState(4, 4, new Set([1, 2]))).toBe('locked') // day 3 is not saved yet
  })

  it('opens a day only when its date has come AND the day before is saved', () => {
    expect(firstUnfinishedDay(new Set())).toBe(1)
    expect(firstUnfinishedDay(new Set([1, 2, 3]))).toBe(4)
    expect(firstUnfinishedDay(new Set(Array.from({ length: 90 }, (_, i) => i + 1)))).toBe(91)
    expect(unlockLimit(7, new Set([1, 2, 3, 4, 5, 6]))).toBe(7) // up to date: today's day
    expect(unlockLimit(7, new Set([1, 2, 3]))).toBe(4) // behind: catch up on day 4 first
    expect(unlockLimit(3, new Set([1, 2, 3, 4, 5]))).toBe(3) // saved ahead is impossible, but the date still caps it
    expect(unlockLimit(120, new Set(Array.from({ length: 90 }, (_, i) => i + 1)))).toBe(90)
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
    expect([examQuestionTarget('window'), examQuestionTarget('mega'), examQuestionTarget('final')]).toEqual([10, 25, 40])
  })
})
