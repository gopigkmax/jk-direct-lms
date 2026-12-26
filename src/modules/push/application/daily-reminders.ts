import { istDate, slotAt, staffReminders, studentReminder, type DailyReminder, type ReminderSlot, type StaffFacts, type StudentFacts } from '../domain/reminders'

/** One person who has turned notifications on, with what they are allowed to do. */
export interface Recipient {
  id: string
  permissions: ReadonlySet<string>
}

/** Everything the reminders need from outside; the use-case below only decides who hears what. */
export interface ReminderDeps {
  /** Active people with at least one device. */
  recipients(): Promise<Recipient[]>
  studentFacts(appUserId: string, slot: ReminderSlot): Promise<StudentFacts>
  /** The same for every director, so it is read once per run. */
  staffFacts(): Promise<StaffFacts>
  send(appUserId: string, reminder: DailyReminder): Promise<{ delivered: number }>
}

export interface ReminderRun {
  slot: ReminderSlot | null
  date: string
  /** People with notifications on who could be sent something in this slot. */
  students: number
  staff: number
  /** Notifications that would go (dry run) or were handed to a device. */
  notifications: number
  devices: number
}

/**
 * Send this half-hour's reminders. Students are told by what they may see (a director also sees the
 * student screens but is sent the staff lines instead); who is staff is decided by permission, never by
 * role name. `dry` counts without sending; `forceSlot` is for checking a slot out of hours (dry only).
 */
export async function sendDailyReminders(deps: ReminderDeps, now: Date, opts: { dry?: boolean; forceSlot?: ReminderSlot } = {}): Promise<ReminderRun> {
  const date = istDate(now)
  const slot = opts.forceSlot ?? slotAt(now)
  const run: ReminderRun = { slot, date, students: 0, staff: 0, notifications: 0, devices: 0 }
  if (!slot) return run

  const people = await deps.recipients()
  const directors = people.filter((p) => p.permissions.has('smart-topic:manage'))
  const learners = people.filter((p) => !p.permissions.has('smart-topic:manage') && (p.permissions.has('smart-topic:view') || p.permissions.has('task:view')))

  const deliver = async (id: string, reminder: DailyReminder) => {
    run.notifications += 1
    if (opts.dry) return
    try {
      run.devices += (await deps.send(id, reminder)).delivered
    } catch (e) {
      console.warn('[reminders] could not send', reminder.slot, (e as Error).message)
    }
  }

  if (slot === 'topic' || slot === 'tasks' || slot === 'exam' || slot === 'missed') {
    // Missed work follows the enrolment, so a director who is also on the programme hears about theirs.
    const audience = slot === 'missed' ? people.filter((p) => p.permissions.has('smart-topic:view')) : learners
    for (const person of audience) {
      try {
        const reminder = studentReminder(slot, await deps.studentFacts(person.id, slot), date)
        if (!reminder) continue
        run.students += 1
        await deliver(person.id, reminder)
      } catch (e) {
        console.warn('[reminders] could not read a student', (e as Error).message)
      }
    }
  } else if (directors.length > 0) {
    const lines = staffReminders(slot, await deps.staffFacts(), date)
    if (lines.length > 0) {
      for (const person of directors) {
        run.staff += 1
        for (const line of lines) await deliver(person.id, line)
      }
    }
  }
  return run
}
