import { describe, expect, it } from 'vitest'
import { istDate, missedWork, programmeGaps, slotAt, staffReminders, studentReminder, type ProgrammeSnapshot, type StaffFacts, type StudentFacts } from './reminders'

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
    expect(slotAt(ist('2026-12-16T10:00:00'))).toBe('setup1')
    expect(slotAt(ist('2026-12-16T14:15:00'))).toBe('setup2')
    expect(slotAt(ist('2026-12-16T19:00:00'))).toBe('setup3')
    expect(slotAt(ist('2026-12-16T20:00:00'))).toBe('missed')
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

const none: StudentFacts = { topic: null, tasksWaiting: 0, exam: null, missed: null }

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

const quiet: StaffFacts = { emptyProgrammes: 0, topicsWithoutNotes: 0, examsToAdd: 0, studentsNeedingAttention: 0, questionsWaiting: 0 }

describe('staffReminders', () => {
  it('sends the morning lines for what needs them', () => {
    const r = staffReminders('staff', { ...quiet, topicsWithoutNotes: 3, studentsNeedingAttention: 5, questionsWaiting: 12 }, 'd')
    expect(r.map((x) => x.title)).toEqual(['Morning! 3 topics coming up are still waiting for notes', '5 students are missing you. A little nudge?'])
  })

  it('sends the question review in the afternoon', () => {
    const r = staffReminders('review', { ...quiet, questionsWaiting: 12 }, 'd')
    expect(r.map((x) => x.title)).toEqual(['Psst! 12 new questions are waiting for your eyes'])
  })

  it('leaves out anything that is fine, and is silent when all is well', () => {
    expect(staffReminders('staff', { ...quiet, studentsNeedingAttention: 1 }, 'd').map((x) => x.title)).toEqual(['1 student is missing you. A little nudge?'])
    expect(staffReminders('staff', quiet, 'd')).toEqual([])
    expect(staffReminders('review', quiet, 'd')).toEqual([])
    expect(staffReminders('topic', { ...quiet, topicsWithoutNotes: 3, studentsNeedingAttention: 5, questionsWaiting: 9 }, 'd')).toEqual([])
  })
})

describe('setup nudges for a new programme', () => {
  it('goes out three times a day while a programme is empty, as one line', () => {
    for (const slot of ['setup1', 'setup2', 'setup3'] as const) {
      const r = staffReminders(slot, { ...quiet, emptyProgrammes: 1 }, '2026-12-16')
      expect(r.map((x) => x.title)).toEqual(['Psst! Your programme is waiting for students and topics'])
      expect(r[0].tag).toBe('setup:2026-12-16')
    }
    expect(staffReminders('setup2', { ...quiet, emptyProgrammes: 2 }, 'd')[0].title).toContain('programmes are')
  })

  it('stays quiet once nothing is empty, and in the other slots', () => {
    expect(staffReminders('setup1', quiet, 'd')).toEqual([])
    expect(staffReminders('staff', { ...quiet, emptyProgrammes: 1 }, 'd')).toEqual([])
  })
})

describe('programmeGaps', () => {
  const base: ProgrammeSnapshot = { students: 0, currentDay: 0, daysWithNotes: [], exams: [] }

  it('a programme with no students and no topics is empty', () => {
    expect(programmeGaps(base).empty).toBe(true)
  })

  it('one student or one topic is enough to stop the setup nudge', () => {
    expect(programmeGaps({ ...base, students: 1, currentDay: 1 }).empty).toBe(false)
    expect(programmeGaps({ ...base, daysWithNotes: [1] }).empty).toBe(false)
  })

  it('without students there are no topic or exam nudges', () => {
    expect(programmeGaps({ ...base, daysWithNotes: [1], exams: [{ dayNumber: 5, windowDays: 3, questionCount: 0 }] })).toEqual({ empty: false, topicsMissing: 0, examsMissing: 0 })
  })

  it('counts topics from today to three days ahead that have no notes', () => {
    const g = programmeGaps({ ...base, students: 2, currentDay: 10, daysWithNotes: [10, 11] })
    expect(g.topicsMissing).toBe(2) // days 12 and 13
  })

  it('is quiet when the next days are covered, even if far-off days are empty', () => {
    expect(programmeGaps({ ...base, students: 1, currentDay: 10, daysWithNotes: [10, 11, 12, 13] }).topicsMissing).toBe(0)
  })

  it('asks for an exam only when it is close and still has no questions', () => {
    const exams = [
      { dayNumber: 5, windowDays: 3, questionCount: 0 },
      { dayNumber: 10, windowDays: 3, questionCount: 20 },
      { dayNumber: 15, windowDays: 3, questionCount: 0 },
      { dayNumber: 90, windowDays: 7, questionCount: 0 },
    ]
    expect(programmeGaps({ ...base, students: 1, currentDay: 3, daysWithNotes: [3, 4, 5, 6], exams }).examsMissing).toBe(1) // day 5
    expect(programmeGaps({ ...base, students: 1, currentDay: 12, daysWithNotes: [12, 13, 14, 15], exams }).examsMissing).toBe(1) // day 15 only
    expect(programmeGaps({ ...base, students: 1, currentDay: 20, daysWithNotes: [20, 21, 22, 23], exams }).examsMissing).toBe(0) // all earlier windows are over
  })
})

describe('missed work', () => {
  const day = (dayNumber: number, state: string, hasNotes = true) => ({ dayNumber, state, hasNotes })
  const exam = (dayNumber: number, state: string, questionCount = 25) => ({ state, questionCount, slot: { dayNumber, windowDays: 3, coversFrom: dayNumber - 4, coversTo: dayNumber } })
  const plan = { name: 'JK' as string | null, currentDay: 12, dayBase: '/smart-topics/day', days: [] as ReturnType<typeof day>[], exams: [] as ReturnType<typeof exam>[] }
  const say = (over: Partial<typeof plan>) => studentReminder('missed', { ...none, missed: missedWork({ ...plan, ...over }) }, 'd')

  it('names the student, counts what they missed and starts at the first missed day', () => {
    const r = say({ days: [day(1, 'behind'), day(2, 'behind'), day(3, 'read')], exams: [exam(5, 'missed')] })
    expect(r).toMatchObject({ title: 'JK, you’ve missed 2 topics and 1 exam. Let’s catch up, start with Day 1!', url: '/smart-topics/day/1', tag: 'missed:d' })
  })

  it('reads naturally for one topic', () => {
    expect(say({ name: 'gouri s', days: [day(7, 'behind')] })?.title).toBe('Gouri, you’ve missed 1 topic. Let’s catch up with Day 7!')
  })

  it('leaves out today, days without notes, open exams and exams that never had questions', () => {
    expect(say({ days: [day(11, 'behind', false), day(12, 'today')], exams: [exam(5, 'missed', 0), exam(10, 'open')] })).toBeNull()
  })

  it('mentions a missed exam on its own once, the day after it closed', () => {
    const exams = [exam(5, 'missed')]
    expect(say({ currentDay: 8, exams })?.title).toBe('JK, you missed the days 1–5 exam. Don’t miss the next one!')
    expect(say({ currentDay: 9, exams })).toBeNull()
  })

  it('still reads well without a name, and is silent off the programme', () => {
    expect(say({ name: null, days: [day(7, 'behind')] })?.title).toBe('You’ve missed 1 topic. Let’s catch up with Day 7!')
    expect(studentReminder('missed', none, 'd')).toBeNull()
  })
})
