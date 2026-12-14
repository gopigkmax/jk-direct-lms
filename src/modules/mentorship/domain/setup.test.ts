import { describe, expect, it } from 'vitest'
import { PROGRAMME_DAYS, examSlots } from './schedule'
import { nextSetupTask } from './setup'

const savedDays = (upTo: number) => Array.from({ length: upTo }, (_, i) => ({ dayNumber: i + 1, savedAt: new Date(0) }))
const filledExams = (upTo: number) => examSlots().filter((s) => s.dayNumber <= upTo).map((s) => ({ dayNumber: s.dayNumber, questionCount: 10 }))
const firstExam = examSlots()[0].dayNumber

describe('what to set up next', () => {
  it('asks for the first topic not saved, a draft counting as not saved', () => {
    expect(nextSetupTask([], [])).toEqual({ kind: 'topic', dayNumber: 1 })
    expect(nextSetupTask([...savedDays(2), { dayNumber: 3, savedAt: null }], [])).toEqual({ kind: 'topic', dayNumber: 3 })
  })

  it('asks for an exam paper once the topics up to it are saved', () => {
    expect(nextSetupTask(savedDays(firstExam), [])).toEqual({ kind: 'exam', dayNumber: firstExam })
    expect(nextSetupTask(savedDays(firstExam), [{ dayNumber: firstExam, questionCount: 0 }])).toEqual({ kind: 'exam', dayNumber: firstExam })
  })

  it('moves to review when nothing is missing', () => {
    expect(nextSetupTask(savedDays(PROGRAMME_DAYS), filledExams(PROGRAMME_DAYS))).toEqual({ kind: 'review' })
  })
})
