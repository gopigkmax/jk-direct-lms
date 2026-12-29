import { describe, expect, it } from 'vitest'
import {
  TaskValidationError,
  markOf,
  dateInIst,
  defaultTaskBrief,
  defaultWeekTasks,
  isTaskForJoiner,
  normalizeTaskEdit,
  secondsLeft,
  taskStatus,
  examOpensOn,
  weekLabel,
  weekStartOf,
} from './task'

const MONDAY = '2026-11-23'

describe('weeks', () => {
  it('finds the Monday of any day', () => {
    expect(weekStartOf('2026-11-23')).toBe(MONDAY)
    expect(weekStartOf('2026-11-26')).toBe(MONDAY)
    expect(weekStartOf('2026-11-29')).toBe(MONDAY) // Sunday belongs to the week before it
    expect(weekStartOf('2026-11-30')).toBe('2026-11-30')
  })

  it('labels a week', () => {
    expect(weekLabel(MONDAY)).toBe('23 – 29 Nov')
    expect(weekLabel('2026-11-30')).toBe('30 Nov – 6 Dec')
  })

  it('reads the IST date of a moment', () => {
    expect(dateInIst(new Date('2026-11-25T19:00:00Z'))).toBe('2026-11-26') // 00:30 IST
  })

  it('sets up four tasks on their days', () => {
    const tasks = defaultWeekTasks(MONDAY)
    expect(tasks.map((t) => [t.kind, t.opensOn, t.dueOn, t.target])).toEqual([
      ['current_affairs', MONDAY, '2026-11-24', 50],
      ['maths', MONDAY, '2026-11-26', 30],
      ['vocabulary', MONDAY, '2026-11-28', null],
      ['exam', '2026-11-29', '2026-11-29', null],
    ])
    expect(tasks[3].durationMinutes).toBe(30)
  })

  it('only starts a week on a Monday', () => {
    expect(() => defaultWeekTasks('2026-11-24')).toThrow(TaskValidationError)
  })
})

describe('editing a task', () => {
  it('accepts dates inside the week', () => {
    expect(normalizeTaskEdit({ kind: 'maths' }, MONDAY, { opensOn: MONDAY, dueOn: '2026-11-27', target: '25', note: '  Ch 4 ' })).toEqual({
      note: 'Ch 4',
      opensOn: MONDAY,
      dueOn: '2026-11-27',
      target: 25,
      durationMinutes: null,
    })
  })

  it('rejects a due date before it opens, or far outside the week', () => {
    expect(() => normalizeTaskEdit({ kind: 'maths' }, MONDAY, { opensOn: '2026-11-26', dueOn: '2026-11-25' })).toThrow(TaskValidationError)
    expect(() => normalizeTaskEdit({ kind: 'maths' }, MONDAY, { opensOn: MONDAY, dueOn: '2026-12-20' })).toThrow(TaskValidationError)
  })

  it('needs a time limit for the exam', () => {
    expect(() => normalizeTaskEdit({ kind: 'exam' }, MONDAY, { opensOn: '2026-11-29', dueOn: '2026-11-29', durationMinutes: '' })).toThrow(TaskValidationError)
    expect(normalizeTaskEdit({ kind: 'exam' }, MONDAY, { opensOn: '2026-11-29', dueOn: '2026-11-29', durationMinutes: 45, target: 10 })).toMatchObject({ durationMinutes: 45, target: null })
  })
})

describe('task status', () => {
  const maths = { kind: 'maths' as const, opensOn: MONDAY, dueOn: '2026-11-26' }
  const exam = { kind: 'exam' as const, opensOn: '2026-11-29', dueOn: '2026-11-29' }

  it('walks an upload through the week', () => {
    expect(taskStatus({ task: { ...maths, opensOn: '2026-11-24' }, today: MONDAY })).toBe('upcoming')
    expect(taskStatus({ task: maths, today: '2026-11-25' })).toBe('open')
    expect(taskStatus({ task: maths, today: '2026-11-26' })).toBe('due_today')
    expect(taskStatus({ task: maths, today: '2026-11-27' })).toBe('overdue')
  })

  it('knows on time from late', () => {
    expect(taskStatus({ task: maths, today: '2026-11-28', firstUploadOn: '2026-11-26' })).toBe('submitted')
    expect(taskStatus({ task: maths, today: '2026-11-28', firstUploadOn: '2026-11-27' })).toBe('late')
  })

  it('follows the teacher', () => {
    expect(taskStatus({ task: maths, today: '2026-11-28', firstUploadOn: '2026-11-26', review: { status: 'checked' } })).toBe('done')
    expect(taskStatus({ task: maths, today: '2026-11-28', firstUploadOn: '2026-11-26', review: { status: 'redo' } })).toBe('redo')
    expect(taskStatus({ task: maths, today: '2026-11-28', firstUploadOn: '2026-11-26', review: { status: 'redo' }, uploadedAfterRedo: true })).toBe('submitted')
  })

  it('opens the exam on its day only', () => {
    expect(taskStatus({ task: exam, today: '2026-11-28' })).toBe('upcoming')
    expect(taskStatus({ task: exam, today: '2026-11-29' })).toBe('due_today')
    expect(taskStatus({ task: exam, today: '2026-11-29', examStarted: true })).toBe('in_progress')
    expect(taskStatus({ task: exam, today: '2026-11-30' })).toBe('missed')
    expect(taskStatus({ task: exam, today: '2026-11-30', examSubmitted: true })).toBe('done')
  })
})

describe('week card circles', () => {
  it('ticks hand-ins, crosses misses', () => {
    expect(['submitted', 'late', 'done'].map((s) => markOf(s as never))).toEqual(['done', 'done', 'done'])
    expect(markOf('overdue')).toBe('missed')
    expect(markOf('missed')).toBe('missed')
    expect(markOf('redo')).toBe('open')
    expect(markOf('upcoming')).toBe('upcoming')
  })
})

describe('when an exam opens', () => {
  const exam = { kind: 'exam' as const, opensOn: '2026-11-29' }
  it('opens on the IST day its paper came in, never later than its set day', () => {
    expect(examOpensOn(exam, null)).toBe('2026-11-29')
    expect(examOpensOn(exam, new Date('2026-11-24T19:00:00Z'))).toBe('2026-11-25')
    expect(examOpensOn(exam, new Date('2026-12-02T06:00:00Z'))).toBe('2026-11-29')
  })
  it('leaves upload tasks alone', () => {
    expect(examOpensOn({ kind: 'maths', opensOn: '2026-11-23' }, new Date('2026-11-20T06:00:00Z'))).toBe('2026-11-23')
  })
})

describe('exam timer', () => {
  it('counts down and stops at zero', () => {
    const start = new Date('2026-11-29T04:00:00Z')
    expect(secondsLeft(start, 30, new Date('2026-11-29T04:10:00Z'))).toBe(20 * 60)
    expect(secondsLeft(start, 30, new Date('2026-11-29T05:00:00Z'))).toBe(0)
  })
})

describe('a student who joins mid-week', () => {
  it('is not given tasks that were due before they joined', () => {
    expect(isTaskForJoiner({ dueOn: '2026-12-01' }, '2026-12-04')).toBe(false)
    expect(isTaskForJoiner({ dueOn: '2026-12-04' }, '2026-12-04')).toBe(true) // due the day they join: still theirs
    expect(isTaskForJoiner({ dueOn: '2026-12-05' }, '2026-12-04')).toBe(true)
    expect(isTaskForJoiner({ dueOn: '2026-12-01' }, null)).toBe(true) // join date unknown: everything counts
  })
})

describe('what to write', () => {
  it('gives every upload task a plain brief when the teacher left no note', () => {
    expect(defaultTaskBrief({ kind: 'current_affairs', target: 50 })).toContain('50 current-affairs questions')
    expect(defaultTaskBrief({ kind: 'maths', target: 30 })).toContain('30 maths questions')
    expect(defaultTaskBrief({ kind: 'vocabulary', target: null })).toContain('English and Malayalam vocabulary')
    expect(defaultTaskBrief({ kind: 'vocabulary', target: 40 })).toContain('Aim for 40')
  })
})

describe('an exam without questions', () => {
  const exam = { kind: 'exam' as const, opensOn: '2027-01-08', dueOn: '2027-01-08' }
  it('is never to do and never missed', () => {
    expect(taskStatus({ task: exam, today: '2027-01-06', hasQuestions: false })).toBe('upcoming')
    expect(taskStatus({ task: exam, today: '2027-01-08', hasQuestions: false })).toBe('no_questions')
    expect(taskStatus({ task: exam, today: '2027-01-09', hasQuestions: false })).toBe('no_questions')
    expect(markOf('no_questions')).toBe('upcoming')
  })
})
