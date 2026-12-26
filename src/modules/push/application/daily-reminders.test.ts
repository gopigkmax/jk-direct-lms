import { describe, expect, it, vi } from 'vitest'
import { sendDailyReminders, type ReminderDeps, type Recipient } from './daily-reminders'
import type { StaffFacts, StudentFacts } from '../domain/reminders'

const ist = (iso: string) => new Date(`${iso}+05:30`)
const student: Recipient = { id: 's1', permissions: new Set(['smart-topic:view', 'task:view']) }
const director: Recipient = { id: 'd1', permissions: new Set(['smart-topic:view', 'smart-topic:manage']) }
const stranger: Recipient = { id: 'x1', permissions: new Set() }

function deps(over: Partial<ReminderDeps> & { people?: Recipient[]; facts?: Partial<StudentFacts>; staff?: Partial<StaffFacts> } = {}) {
  const send = vi.fn<ReminderDeps['send']>(async () => ({ delivered: 1 }))
  const d: ReminderDeps = {
    recipients: async () => over.people ?? [student, director, stranger],
    studentFacts: async () => ({ topic: { dayNumber: 14, url: '/day/14' }, tasksWaiting: 2, exam: null, missed: null, ...over.facts }),
    staffFacts: async () => ({ emptyProgrammes: 0, topicsWithoutNotes: 3, examsToAdd: 0, studentsNeedingAttention: 5, questionsWaiting: 12, ...over.staff }),
    send,
    ...over,
  }
  return { d, send }
}

describe('sendDailyReminders', () => {
  it('wakes students up at 6:30 and nobody else', async () => {
    const { d, send } = deps()
    const run = await sendDailyReminders(d, ist('2026-12-16T06:30:00'))
    expect(run).toMatchObject({ slot: 'topic', students: 1, staff: 0, notifications: 1, devices: 1 })
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith('s1', expect.objectContaining({ title: 'Wake up, champ! Today’s topic is ready' }))
  })

  it('sends directors their morning lines, by permission, never to students or strangers', async () => {
    const { d, send } = deps()
    const run = await sendDailyReminders(d, ist('2026-12-16T08:00:00'))
    expect(run).toMatchObject({ slot: 'staff', staff: 1, students: 0, notifications: 2 })
    expect(send.mock.calls.every(([id]) => id === 'd1')).toBe(true)
  })

  it('keeps quiet outside the half-hours', async () => {
    const { d, send } = deps()
    expect(await sendDailyReminders(d, ist('2026-12-16T07:00:00'))).toMatchObject({ slot: null, notifications: 0 })
    expect(send).not.toHaveBeenCalled()
  })

  it('sends nothing to a student with nothing to do', async () => {
    const { d, send } = deps({ facts: { topic: null } })
    expect(await sendDailyReminders(d, ist('2026-12-16T06:30:00'))).toMatchObject({ students: 0, notifications: 0 })
    expect(send).not.toHaveBeenCalled()
  })

  it('sends nothing to staff when all is well', async () => {
    const { d, send } = deps({ staff: { emptyProgrammes: 0, topicsWithoutNotes: 0, examsToAdd: 0, studentsNeedingAttention: 0, questionsWaiting: 0 } })
    expect(await sendDailyReminders(d, ist('2026-12-16T08:00:00'))).toMatchObject({ staff: 0, notifications: 0 })
    expect(send).not.toHaveBeenCalled()
  })

  it('nudges a director to set up an empty programme, and only a director', async () => {
    const { d, send } = deps({ staff: { emptyProgrammes: 1, topicsWithoutNotes: 0, studentsNeedingAttention: 0, questionsWaiting: 0 } })
    const run = await sendDailyReminders(d, ist('2026-12-16T14:00:00'))
    expect(run).toMatchObject({ slot: 'setup2', students: 0, staff: 1, notifications: 1 })
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith('d1', expect.objectContaining({ title: expect.stringContaining('waiting for students and topics') }))
  })

  it('says nothing at setup time once the programme has a student or a topic', async () => {
    const { d, send } = deps({ staff: { emptyProgrammes: 0, topicsWithoutNotes: 0, studentsNeedingAttention: 0, questionsWaiting: 0 } })
    expect(await sendDailyReminders(d, ist('2026-12-16T19:00:00'))).toMatchObject({ staff: 0, notifications: 0 })
    expect(send).not.toHaveBeenCalled()
  })

  it('a dry run counts without sending, and can look at any slot', async () => {
    const { d, send } = deps()
    const run = await sendDailyReminders(d, ist('2026-12-16T13:10:00'), { dry: true, forceSlot: 'tasks' })
    expect(run).toMatchObject({ slot: 'tasks', students: 1, notifications: 1, devices: 0 })
    expect(send).not.toHaveBeenCalled()
  })

  it('tells everyone on the programme what they missed at 8 pm, a director who is enrolled included', async () => {
    const missed = { name: 'JK', topics: 1, firstDay: { dayNumber: 7, url: '/day/7' }, exams: 0, justClosed: null }
    const { d, send } = deps({ facts: { missed } })
    const run = await sendDailyReminders(d, ist('2026-12-16T20:00:00'))
    expect(run).toMatchObject({ slot: 'missed', notifications: 2 })
    expect(send.mock.calls.map(([id]) => id)).toEqual(['s1', 'd1'])
  })

  it('one failing person does not stop the rest', async () => {
    const second: Recipient = { id: 's2', permissions: new Set(['smart-topic:view']) }
    const send = vi.fn<ReminderDeps['send']>(async (id) => {
      if (id === 's1') throw new Error('push service down')
      return { delivered: 1 }
    })
    const { d } = deps({ people: [student, second], send })
    const run = await sendDailyReminders(d, ist('2026-12-16T06:30:00'))
    expect(send).toHaveBeenCalledTimes(2)
    expect(run.devices).toBe(1)
  })
})
