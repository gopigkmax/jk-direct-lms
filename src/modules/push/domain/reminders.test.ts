import { describe, expect, it } from 'vitest'
import { istDate, slotAt, staffReminders, studentReminder, type StaffFacts, type StudentFacts } from './reminders'

/** A moment given in IST, as a Date (IST is UTC+05:30). */
const ist = (iso: string) => new Date(`${iso}+05:30`)

describe('slotAt', () => {
  it('finds the slot whose half-hour it is, in India time', () => {
    expect(slotAt(ist('2026-12-16T06:30:00'))).toBe('topic')
    expect(slotAt(ist('2026-12-16T06:59:00'))).toBe('topic')
    expect(slotAt(ist('2026-12-16T08:00:00'))).toBe('staff')
    expect(slotAt(ist('2026-12-16T09:00:00'))).toBe('tasks')
    expect(slotAt(ist('2026-12-16T17:00:00'))).toBe('review')
    expect(slotAt(ist('2026-12-16T18:29:00'))).toBe('exam')
  })

  it('is quiet between slots', () => {
    expect(slotAt(ist('2026-12-16T07:00:00'))).toBeNull()
    expect(slotAt(ist('2026-12-16T06:29:00'))).toBeNull()
    expect(slotAt(ist('2026-12-16T18:30:00'))).toBeNull()
    expect(slotAt(ist('2026-12-16T00:00:00'))).toBeNull()
  })

  it('reads the IST clock, not the server clock', () => {
    // 01:00 UTC is 06:30 in India.
    expect(slotAt(new Date('2026-12-16T01:00:00Z'))).toBe('topic')
  })
})

describe('istDate', () => {
  it('rolls the day over at midnight India time', () => {
    expect(istDate(new Date('2026-12-15T18:30:00Z'))).toBe('2026-12-16')
    expect(istDate(new Date('2026-12-15T18:29:00Z'))).toBe('2026-12-15')
  })
})

const none: StudentFacts = { topic: null, tasksWaiting: 0, exam: null }

describe('studentReminder', () => {
  it('wakes them up for today’s topic, once it is ready', () => {
    const r = studentReminder('topic', { ...none, topic: { dayNumber: 14, url: '/smart-topics/p/day/14' } }, '2026-12-16')
    expect(r).toMatchObject({ title: 'Wake up, champ! Today’s topic is ready', url: '/smart-topics/p/day/14', pose: 'wave', tag: 'topic:2026-12-16' })
  })

  it('counts the tasks, and says "is" for one', () => {
    expect(studentReminder('tasks', { ...none, tasksWaiting: 2 }, 'd')?.title).toBe('Psst! 2 tasks are waiting for you')
    expect(studentReminder('tasks', { ...none, tasksWaiting: 1 }, 'd')?.title).toBe('Psst! 1 task is waiting for you')
  })

  it('names the exam that is open', () => {
    const exam = { examId: 'e1', kind: 'mega', url: '/smart-topics/p/exam/e1' }
    expect(studentReminder('exam', { ...none, exam }, 'd')?.title).toBe('Exam time! Your Mega exam is open. Let’s go!')
    expect(studentReminder('exam', { ...none, exam: { ...exam, kind: 'weekly' } }, 'd')?.title).toBe('Exam time! Your exam is open. Let’s go!')
  })

  it('says nothing when there is nothing to do, or at the wrong time of day', () => {
    expect(studentReminder('topic', none, 'd')).toBeNull()
    expect(studentReminder('tasks', none, 'd')).toBeNull()
    expect(studentReminder('exam', none, 'd')).toBeNull()
    expect(studentReminder('staff', { ...none, tasksWaiting: 3 }, 'd')).toBeNull()
    expect(studentReminder('exam', { ...none, tasksWaiting: 3 }, 'd')).toBeNull()
  })

  it('is one short line: no body, no instructions to read', () => {
    const r = studentReminder('tasks', { ...none, tasksWaiting: 4 }, 'd')!
    expect(r.title.length).toBeLessThan(50)
    expect(r).not.toHaveProperty('body')
  })
})

const quiet: StaffFacts = { topicsWithoutNotes: 0, studentsNeedingAttention: 0, questionsWaiting: 0 }

describe('staffReminders', () => {
  it('sends the morning lines for what needs them', () => {
    const r = staffReminders('staff', { topicsWithoutNotes: 3, studentsNeedingAttention: 5, questionsWaiting: 12 }, 'd')
    expect(r.map((x) => x.title)).toEqual(['Morning! 3 topics are still waiting for notes', '5 students are missing you. A little nudge?'])
  })

  it('sends the question review in the afternoon', () => {
    const r = staffReminders('review', { ...quiet, questionsWaiting: 12 }, 'd')
    expect(r.map((x) => x.title)).toEqual(['Psst! 12 new questions are waiting for your eyes'])
  })

  it('leaves out anything that is fine, and is silent when all is well', () => {
    expect(staffReminders('staff', { ...quiet, studentsNeedingAttention: 1 }, 'd').map((x) => x.title)).toEqual(['1 student is missing you. A little nudge?'])
    expect(staffReminders('staff', quiet, 'd')).toEqual([])
    expect(staffReminders('review', quiet, 'd')).toEqual([])
    expect(staffReminders('topic', { topicsWithoutNotes: 3, studentsNeedingAttention: 5, questionsWaiting: 9 }, 'd')).toEqual([])
  })
})
