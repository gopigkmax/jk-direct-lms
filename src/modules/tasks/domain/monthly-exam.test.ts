import { describe, expect, it } from 'vitest'
import { currentMonthlyExam, examSoonLabel, lastDayOf, monthLabel, monthlyStatus, normalizeMonthlyExam } from './monthly-exam'
import { TaskValidationError } from './task'

const exam = { opensOn: '2026-12-27', closesOn: '2026-12-28' }

describe('monthly exam', () => {
  it('names months and finds their last day', () => {
    expect(monthLabel('2026-12')).toBe('December 2026')
    expect(lastDayOf('2028-02')).toBe('2028-02-29')
  })

  it('takes what staff typed, with defaults', () => {
    expect(normalizeMonthlyExam({ month: '2026-12', opensOn: '2026-12-27' })).toEqual({ month: '2026-12', opensOn: '2026-12-27', closesOn: '2026-12-27', durationMinutes: 30 })
    expect(() => normalizeMonthlyExam({ month: '2026-13', opensOn: '2026-12-27' })).toThrow(TaskValidationError)
    expect(() => normalizeMonthlyExam({ month: '2026-12', opensOn: '2026-11-30' })).toThrow(TaskValidationError)
    expect(() => normalizeMonthlyExam({ month: '2026-12', opensOn: '2026-12-27', closesOn: '2026-12-26' })).toThrow(TaskValidationError)
    expect(() => normalizeMonthlyExam({ month: '2026-12', opensOn: '2026-12-27', durationMinutes: 0 })).toThrow(TaskValidationError)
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
