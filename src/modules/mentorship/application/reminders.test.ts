import { describe, expect, it } from 'vitest'
import { directorReminders, studentReminders } from './reminders'
import type { Journey, JourneyDay, JourneyExam } from './use-cases'

const day = (n: number, over: Partial<JourneyDay> = {}): JourneyDay => ({ dayNumber: n, state: 'locked', title: null, hasNotes: true, ...over })
const exam = (over: Partial<JourneyExam> = {}): JourneyExam =>
  ({ examId: 'ex1', slot: { dayNumber: 5, kind: 'window', coversFrom: 1, coversTo: 5 }, state: 'locked', questionCount: 0, daysLeft: 0, opensOn: '2026-12-08', daysUntil: 3, attempt: null, ...over }) as JourneyExam

function journey(over: Partial<Journey> = {}): Journey {
  return {
    programme: { id: 'p1' },
    currentDay: 3,
    days: Array.from({ length: 12 }, (_, i) => day(i + 1)),
    exams: [],
    next: null,
    streak: 0,
    doneToday: false,
    revisionCount: 0,
    today: null,
    links: { dayBase: '/smart-topics/day', examBase: '/smart-topics/exam' },
    ...over,
  } as Journey
}

describe('directorReminders', () => {
  it('sends missing notes to the programme’s Configure screen', () => {
    const j = journey({ days: Array.from({ length: 12 }, (_, i) => day(i + 1, { hasNotes: i + 1 <= 3 })) })
    const [notes] = directorReminders(j, 0)
    expect(notes.title).toBe('7 of the next 7 days have no notes')
    expect(notes.href).toBe('/smart-topics/p1/configure')
  })

  it('sends students needing attention to the Students tab, and the next exam to its editor', () => {
    const r = directorReminders(journey({ next: exam() }), 2)
    expect(r.map((x) => x.href)).toEqual(['/smart-topics/p1/configure?tab=students', '/smart-topics/p1/exam/ex1?from=configure'])
    expect(r[1].sub).toMatch(/^No questions yet/)
    expect(r[1].tone).toBe('rose')
  })

  it('says nothing when everything is ready', () => {
    expect(directorReminders(journey(), 0)).toEqual([])
  })

  it('names the programme when there are several', () => {
    expect(directorReminders(journey(), 1, 'NEET: ')[0].title).toBe('NEET: 1 student needs attention')
  })
})

describe('studentReminders', () => {
  it('leads with an open exam, then revision, missed days and the streak, all as full addresses', () => {
    const j = journey({
      exams: [exam({ state: 'open', daysLeft: 2, questionCount: 20 })],
      revisionCount: 3,
      streak: 4,
      days: [day(1, { state: 'behind', title: 'Cells' }), day(2, { state: 'read' }), day(3, { state: 'today' })],
      today: day(3, { state: 'today' }),
    })
    const r = studentReminders(j)
    expect(r.map((x) => x.kind)).toEqual(['exam', 'revise', 'missed', 'streak'])
    expect(r.map((x) => x.href)).toEqual(['/smart-topics/exam/ex1', '/smart-topics#revise', '/smart-topics/day/1', '/smart-topics/day/3'])
  })

  it('says nothing about an open exam that has no questions yet', () => {
    expect(studentReminders(journey({ exams: [exam({ state: 'open', daysLeft: 2, questionCount: 0 })] }))).toEqual([])
  })

  it('names the exam after it instead, never an opening day that has passed', () => {
    const empty = exam({ state: 'open', daysLeft: 2, questionCount: 0 })
    const later = exam({ examId: 'ex2', opensOn: '2026-12-13' })
    const [r] = studentReminders(journey({ next: empty, exams: [empty, later] }))
    expect(r.id).toBe('exam-next:ex2')
    expect(r.sub).toContain('Opens Sun, 13 Dec')
  })

  it('tells the director an empty exam has already opened', () => {
    const [r] = directorReminders(journey({ next: exam({ state: 'open', daysLeft: 2 }) }), 0)
    expect(r.sub).toBe('No questions yet · opened Tue, 8 Dec')
  })

  it('gives a stable id that changes when the count does', () => {
    expect(studentReminders(journey({ revisionCount: 2 }))[0].id).not.toBe(studentReminders(journey({ revisionCount: 3 }))[0].id)
  })
})
