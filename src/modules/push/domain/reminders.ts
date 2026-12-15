/**
 * DAILY PUSH REMINDERS — pure wording and timing, ZERO I/O.
 *
 * Messy talks to people in one short, friendly line: no instructions, no extra text. The line is the
 * notification's title; the body stays empty. Times are India time (IST, +05:30, no daylight saving).
 */

export type ReminderSlot = 'topic' | 'tasks' | 'exam' | 'staff' | 'review'

/** Which of Messy's pictures goes with the line (see public/messy/<pose>.png). */
export type ReminderPose = 'wave' | 'point' | 'cheer' | 'think'

export interface DailyReminder {
  slot: ReminderSlot
  /** The one line shown on the phone. */
  title: string
  /** Same-origin page a tap opens. */
  url: string
  /** What goes with it: Messy's picture. */
  pose: ReminderPose
  /** Same tag = a repeat of the same reminder replaces the first instead of stacking. */
  tag: string
}

/** Minutes after midnight, IST, at which each slot goes out. The timer runs every 30 minutes. */
export const SLOT_MINUTES: Record<ReminderSlot, number> = {
  topic: 6 * 60 + 30,
  staff: 8 * 60,
  tasks: 9 * 60,
  review: 17 * 60,
  exam: 18 * 60,
}

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000
const WINDOW_MINUTES = 30

/** The calendar day in IST, `YYYY-MM-DD`. */
export function istDate(now: Date): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10)
}

/** Minutes since midnight in IST. */
export function istMinutes(now: Date): number {
  const d = new Date(now.getTime() + IST_OFFSET_MS)
  return d.getUTCHours() * 60 + d.getUTCMinutes()
}

/** The slot whose half-hour this moment falls in, or null between slots. */
export function slotAt(now: Date): ReminderSlot | null {
  const m = istMinutes(now)
  for (const slot of Object.keys(SLOT_MINUTES) as ReminderSlot[]) {
    const start = SLOT_MINUTES[slot]
    if (m >= start && m < start + WINDOW_MINUTES) return slot
  }
  return null
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

// ── students ────────────────────────────────────────────────────────────────

export interface StudentFacts {
  /** Today's topic: its day number and page, only when it is open, has notes and is not finished. */
  topic: { dayNumber: number; url: string } | null
  /** Weekly tasks that are open or due today and not handed in. */
  tasksWaiting: number
  /** An exam that is open right now. */
  exam: { examId: string; kind: string; url: string } | null
}

const examName = (kind: string) => (kind === 'mega' ? 'Mega exam' : kind === 'final' ? 'Final exam' : 'exam')

/** The one reminder a student gets for this slot, or null when there is nothing to say. */
export function studentReminder(slot: ReminderSlot, facts: StudentFacts, date: string): DailyReminder | null {
  if (slot === 'topic' && facts.topic) {
    return { slot, title: 'Wake up, champ! Today’s topic is ready', url: facts.topic.url, pose: 'wave', tag: `topic:${date}` }
  }
  if (slot === 'tasks' && facts.tasksWaiting > 0) {
    const n = facts.tasksWaiting
    return { slot, title: `Psst! ${n} ${plural(n, 'task is', 'tasks are')} waiting for you`, url: '/tasks', pose: 'point', tag: `tasks:${date}` }
  }
  if (slot === 'exam' && facts.exam) {
    const name = examName(facts.exam.kind)
    return { slot, title: `Exam time! Your ${name} is open. Let’s go!`, url: facts.exam.url, pose: 'cheer', tag: `exam:${facts.exam.examId}:${date}` }
  }
  return null
}

// ── staff and super admins ──────────────────────────────────────────────────

export interface StaffFacts {
  /** Topics in the next 7 days with no notes yet, across every programme. */
  topicsWithoutNotes: number
  /** Students who missed 3 or more of the last 7 days. */
  studentsNeedingAttention: number
  /** Questions uploaded and waiting for a director's approval. */
  questionsWaiting: number
}

/** What a director gets for this slot: possibly several lines, one per thing that needs them. */
export function staffReminders(slot: ReminderSlot, facts: StaffFacts, date: string): DailyReminder[] {
  const out: DailyReminder[] = []
  if (slot === 'staff') {
    const t = facts.topicsWithoutNotes
    if (t > 0) out.push({ slot, title: `Morning! ${t} ${plural(t, 'topic is', 'topics are')} still waiting for notes`, url: '/smart-topics', pose: 'wave', tag: `notes:${date}` })
    const s = facts.studentsNeedingAttention
    if (s > 0) out.push({ slot, title: `${s} ${plural(s, 'student is', 'students are')} missing you. A little nudge?`, url: '/smart-topics', pose: 'think', tag: `students:${date}` })
  }
  if (slot === 'review') {
    const q = facts.questionsWaiting
    if (q > 0) out.push({ slot, title: `Psst! ${q} new ${plural(q, 'question is', 'questions are')} waiting for your eyes`, url: '/smart-topics', pose: 'point', tag: `review:${date}` })
  }
  return out
}
