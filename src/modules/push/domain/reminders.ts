/**
 * DAILY PUSH REMINDERS — pure wording and timing, ZERO I/O.
 *
 * Messy talks to people in one short, friendly line: no instructions, no extra text. The line is the
 * notification's title; the body stays empty. Times are India time (IST, +05:30, no daylight saving).
 */

export type ReminderSlot = 'topic' | 'tasks' | 'exam' | 'staff' | 'review' | 'setup1' | 'setup2' | 'setup3' | 'missed'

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
  // A new programme with no students and no topics yet: three gentle nudges a day.
  setup1: 10 * 60,
  setup2: 14 * 60,
  setup3: 19 * 60,
  // What an enrolled student has missed, by name; every evening until they catch up.
  missed: 20 * 60,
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
  /** What they have missed so far, or null when they are not on a programme. */
  missed: MissedWork | null
}

export interface MissedWork {
  /** The student's first name, or null when we don't know it. */
  name: string | null
  /** Topics whose date has passed, that have notes and were never finished. */
  topics: number
  /** The earliest of those: where to catch up from. */
  firstDay: { dayNumber: number; url: string } | null
  /** Exams whose window closed without them sitting it. */
  exams: number
  /** The exam whose window closed last night, if they missed it. */
  justClosed: { coversFrom: number; coversTo: number } | null
}

/** "devasree k" → "Devasree"; null when there is no name. */
export function firstName(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0]
  return first ? first[0].toUpperCase() + first.slice(1) : null
}

/** Count what a student has missed from their plan. Pure: open exams, topics without notes and exams that never had questions don't count. */
export function missedWork(p: {
  name: string | null
  currentDay: number
  dayBase: string
  days: readonly { dayNumber: number; state: string; hasNotes: boolean }[]
  exams: readonly { state: string; questionCount: number; slot: { dayNumber: number; windowDays: number; coversFrom: number; coversTo: number } }[]
}): MissedWork {
  const topics = p.days.filter((d) => d.state === 'behind' && d.hasNotes)
  const exams = p.exams.filter((e) => e.state === 'missed' && e.questionCount > 0)
  const closed = exams.find((e) => e.slot.dayNumber + e.slot.windowDays === p.currentDay)
  const first = topics[0]
  return {
    name: firstName(p.name),
    topics: topics.length,
    firstDay: first ? { dayNumber: first.dayNumber, url: `${p.dayBase}/${first.dayNumber}` } : null,
    exams: exams.length,
    justClosed: closed ? { coversFrom: closed.slot.coversFrom, coversTo: closed.slot.coversTo } : null,
  }
}

function missedReminder(m: MissedWork, date: string): DailyReminder | null {
  const line = (text: string) => (m.name ? `${m.name}, ${text}` : text[0].toUpperCase() + text.slice(1))
  const base = { slot: 'missed' as const, pose: 'point' as const, tag: `missed:${date}` }
  if (m.firstDay) {
    const what = `${m.topics} ${plural(m.topics, 'topic', 'topics')}${m.exams > 0 ? ` and ${m.exams} ${plural(m.exams, 'exam', 'exams')}` : ''}`
    const how = m.topics === 1 ? `Let’s catch up with Day ${m.firstDay.dayNumber}!` : `Let’s catch up, start with Day ${m.firstDay.dayNumber}!`
    return { ...base, title: line(`you’ve missed ${what}. ${how}`), url: m.firstDay.url }
  }
  // A closed exam can't be sat any more, so on its own it is mentioned once: the evening after it closed.
  if (m.justClosed) {
    return { ...base, title: line(`you missed the days ${m.justClosed.coversFrom}–${m.justClosed.coversTo} exam. Don’t miss the next one!`), url: '/smart-topics' }
  }
  return null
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
  if (slot === 'missed' && facts.missed) return missedReminder(facts.missed, date)
  return null
}

// ── staff and super admins ──────────────────────────────────────────────────

export interface StaffFacts {
  /** Programmes with no students and no topics at all yet (nudged three times a day until one is added). */
  emptyProgrammes: number
  /** Topics due in the next few days (or today) that have no notes yet, in programmes that have students. */
  topicsWithoutNotes: number
  /** Exams about to open (or open now) that have no questions yet. */
  examsToAdd: number
  /** Students who missed 3 or more of the last 7 days. */
  studentsNeedingAttention: number
  /** Questions uploaded and waiting for a director's approval. */
  questionsWaiting: number
}

/** How many days ahead of the furthest student a missing topic or exam is worth a nudge. */
export const LOOKAHEAD_DAYS = 3

/** What one programme looks like, as plain numbers (read by the infrastructure layer). */
export interface ProgrammeSnapshot {
  /** Active students. */
  students: number
  /** The furthest day any active student is on today (0 when there are none). */
  currentDay: number
  /** Day numbers that already have a topic with notes. */
  daysWithNotes: readonly number[]
  /** Every exam row: its day, how long its window stays open, and how many questions it has. */
  exams: readonly { dayNumber: number; windowDays: number; questionCount: number }[]
}

export interface ProgrammeGaps {
  /** No students and no topics: the programme has only just been created. */
  empty: boolean
  topicsMissing: number
  examsMissing: number
}

/** What still needs a director's hand in one programme. Pure counting, no I/O. */
export function programmeGaps(p: ProgrammeSnapshot): ProgrammeGaps {
  const empty = p.students === 0 && p.daysWithNotes.length === 0
  if (p.students === 0) return { empty, topicsMissing: 0, examsMissing: 0 }
  const have = new Set(p.daysWithNotes)
  const to = Math.min(90, p.currentDay + LOOKAHEAD_DAYS)
  let topicsMissing = 0
  for (let d = Math.max(1, p.currentDay); d <= to; d += 1) if (!have.has(d)) topicsMissing += 1
  // An exam needs its questions from LOOKAHEAD_DAYS before it opens until its window closes.
  const examsMissing = p.exams.filter((e) => e.questionCount === 0 && e.dayNumber <= p.currentDay + LOOKAHEAD_DAYS && p.currentDay < e.dayNumber + e.windowDays).length
  return { empty, topicsMissing, examsMissing }
}

/** What a director gets for this slot: possibly several lines, one per thing that needs them. */
export function staffReminders(slot: ReminderSlot, facts: StaffFacts, date: string): DailyReminder[] {
  const out: DailyReminder[] = []
  if (slot === 'setup1' || slot === 'setup2' || slot === 'setup3') {
    const n = facts.emptyProgrammes
    // One tag for the whole day: a later nudge replaces the earlier one instead of stacking.
    if (n > 0) out.push({ slot, title: `Psst! ${n === 1 ? 'Your programme is' : 'Your programmes are'} waiting for students and topics`, url: '/smart-topics', pose: 'wave', tag: `setup:${date}` })
  }
  if (slot === 'staff') {
    const t = facts.topicsWithoutNotes
    if (t > 0) out.push({ slot, title: `Morning! ${t} ${plural(t, 'topic coming up is', 'topics coming up are')} still waiting for notes`, url: '/smart-topics', pose: 'wave', tag: `notes:${date}` })
    const x = facts.examsToAdd
    if (x > 0) out.push({ slot, title: `Heads up! ${x} ${plural(x, 'exam needs', 'exams need')} questions soon`, url: '/smart-topics', pose: 'point', tag: `exams:${date}` })
    const s = facts.studentsNeedingAttention
    if (s > 0) out.push({ slot, title: `${s} ${plural(s, 'student is', 'students are')} missing you. A little nudge?`, url: '/smart-topics', pose: 'think', tag: `students:${date}` })
  }
  if (slot === 'review') {
    const q = facts.questionsWaiting
    if (q > 0) out.push({ slot, title: `Psst! ${q} new ${plural(q, 'question is', 'questions are')} waiting for your eyes`, url: '/smart-topics', pose: 'point', tag: `review:${date}` })
  }
  return out
}
