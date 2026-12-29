import { describe, expect, it } from 'vitest'
import { addMonths, currentMonthlyExam, defaultMonthlyExam, examSoonLabel, lastDayOf, monthLabel, monthlyStatus, normalizeMonthlyExam } from './monthly-exam'
import { TaskValidationError } from './task'

const exam = { opensOn: '2026-12-27', closesOn: '2026-12-28' }

describe('monthly exam', () => {
  it('names months and finds their last day', () => {
    expect(monthLabel('2026-12')).toBe('December 2026')
    expect(lastDayOf('2028-02')).toBe('2028-02-29')
    expect(addMonths('2026-12', 1)).toBe('2027-01')
  })

  it('takes what staff typed, with defaults', () => {
    expect(normalizeMonthlyExam('2026-12', { opensOn: '2026-12-27' })).toEqual({ opensOn: '2026-12-27', closesOn: '2026-12-27', durationMinutes: 90 })
    expect(() => normalizeMonthlyExam('2026-12', { opensOn: '2026-11-30' })).toThrow(TaskValidationError)
    expect(() => normalizeMonthlyExam('2026-12', { opensOn: '2026-12-27', closesOn: '2026-12-26' })).toThrow(TaskValidationError)
    expect(() => normalizeMonthlyExam('2026-12', { opensOn: '2026-12-27', durationMinutes: 0 })).toThrow(TaskValidationError)
  })

  it('starts out closed, for the whole month', () => {
    expect(defaultMonthlyExam('maths', '2027-02')).toEqual({ subject: 'maths', month: '2027-02', opensOn: '2027-02-01', closesOn: '2027-02-28', durationMinutes: 90, published: false })
  })

  it('opens on its day and closes after the last day', () => {
    expect(monthlyStatus(exam, '2026-12-26', false, false)).toBe('upcoming')
    expect(monthlyStatus(exam, '2026-12-27', false, false)).toBe('open')
    expect(monthlyStatus(exam, '2026-12-29', false, false)).toBe('missed')
    expect(monthlyStatus(exam, '2026-12-29', true, false)).toBe('in_progress')
    expect(monthlyStatus(exam, '2026-12-29', true, true)).toBe('done')
  })

  it('shows the next exam, else the last one', () => {
    const nov = { opensOn: '2026-11-29', closesOn: '2026-11-29' }
    expect(currentMonthlyExam([nov, exam], '2026-12-01')).toBe(exam)
    expect(currentMonthlyExam([nov, exam], '2027-01-05')).toBe(exam)
    expect(currentMonthlyExam([], '2026-12-01')).toBeNull()
    // One handed in gives way to the next, and is shown again when there is none.
    const jan = { opensOn: '2027-01-01', closesOn: '2027-01-31' }
    expect(currentMonthlyExam([exam, jan], '2026-12-27', (e) => e === exam)).toBe(jan)
    expect(currentMonthlyExam([exam], '2026-12-27', (e) => e === exam)).toBe(exam)
  })

  it('flags Home from three days before until it closes', () => {
    expect(examSoonLabel(exam, '2026-12-23')).toBeNull()
    expect(examSoonLabel(exam, '2026-12-24')).toBe('Exam in 3 days')
    expect(examSoonLabel(exam, '2026-12-26')).toBe('Exam tomorrow')
    expect(examSoonLabel(exam, '2026-12-28')).toBe('Exam open now')
    expect(examSoonLabel(exam, '2026-12-29')).toBeNull()
  })

  it('stops flagging once it is handed in, and while there is nothing to sit', () => {
    expect(examSoonLabel(exam, '2026-12-28', { submitted: true, questions: 5 })).toBeNull()
    expect(examSoonLabel(exam, '2026-12-28', { questions: 0 })).toBeNull()
    expect(examSoonLabel(exam, '2026-12-25', { questions: 0 })).toBe('Exam in 2 days')
  })
})
