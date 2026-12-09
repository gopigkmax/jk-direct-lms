/**
 * COMPANION domain — Mithra. Pure logic, ZERO I/O.
 *
 * Every person who may use it gets their own companion. It COACHES a student and ASSISTS staff (who
 * see the class). Two rules shape everything here, both about cost:
 *   - The AI runs only when the person writes to it. The quick buttons (quiz, weak areas, today's
 *     topic, who's behind) are built from the app's own data, with no AI.
 *   - It never chases anyone, except once: a student away from their study for AWAY_DAYS days gets a
 *     "welcome back" the next time they open it (written here, not by the AI).
 * Each day the chat opens with a hello (written here, no AI) that holds the option buttons; staff also
 * get the class's day at a glance under it, so they never have to ask.
 *
 * Tone: a student's Mithra is a cool, easy-going buddy ("tension adikanda"); staff and the owner get a
 * professional assistant with a light, friendly touch.
 */

import { examState, slotForDay } from '@/modules/mentorship/domain/schedule'

export type CompanionMode = 'coach' | 'assistant'

export type CompanionAuthor = 'me' | 'mithra'

/** How the app draws a message: plain text, or a card built from the app's own data. */
export type CompanionKind = 'text' | 'hello' | 'briefing' | 'quiz' | 'weak' | 'today' | 'behind' | 'top' | 'welcome' | 'notice'

export type CompanionAction = 'quiz' | 'weak' | 'today' | 'behind' | 'top'

export interface CompanionMessageEntity {
  id: string
  appUserId: string
  author: CompanionAuthor
  kind: CompanionKind
  body: string
  data: unknown
  usedAi: boolean
  createdAt: Date
}

/** Replies the AI may write per person per day (IST). The quick buttons never count. */
export const DAILY_AI_LIMIT: Record<CompanionMode, number> = {
  coach: 30,
  assistant: 60,
}

/** Days without studying before the one "welcome back". */
export const AWAY_DAYS = 4

/** Longest message a person may send. */
export const MAX_MESSAGE_CHARS = 1500

/** How many earlier messages the AI sees (a short memory keeps every call cheap). */
export const HISTORY_FOR_AI = 8

export const QUIZ_SIZE = 5

export class CompanionValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CompanionValidationError'
  }
}

/** Over today's limit: answered 409 with a message the person reads. */
export class CompanionLimitConflictError extends Error {
  constructor(limit: number) {
    super(`That's all ${limit} of today's questions. The buttons below still work, and you can ask again tomorrow.`)
    this.name = 'CompanionLimitConflictError'
  }
}

/** Biggest photo or PDF a person may send Mithra. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024

/** What Mithra is asked when a photo or PDF comes with no words. */
export const ATTACHMENT_ONLY_TEXT = 'Please explain this.'

/** A typed message. With a photo or PDF attached the words may be left out. */
export function cleanMessage(raw: unknown, hasAttachment = false): string {
  const text = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : ''
  if (!text && hasAttachment) return ATTACHMENT_ONLY_TEXT
  if (!text) throw new CompanionValidationError('Type a message first.')
  if (text.length > MAX_MESSAGE_CHARS) throw new CompanionValidationError(`Keep it under ${MAX_MESSAGE_CHARS} characters.`)
  return text
}

export function actionsFor(mode: CompanionMode): CompanionAction[] {
  return mode === 'coach' ? ['today', 'quiz', 'weak'] : ['behind', 'top']
}

export const ACTION_LABEL: Record<CompanionAction, string> = {
  today: "Today's topic",
  quiz: 'Quiz me',
  weak: 'My weak areas',
  behind: "Who's behind today?",
  top: "Who's doing well?",
}

export function isAction(value: unknown, mode: CompanionMode): value is CompanionAction {
  return typeof value === 'string' && (actionsFor(mode) as string[]).includes(value)
}

// ── welcome back ─────────────────────────────────────────────────────────────

const DAY_MS = 86_400_000

/** Whole days between the last study and now. */
export function daysAway(lastStudyAt: Date, now: Date): number {
  return Math.floor((now.getTime() - lastStudyAt.getTime()) / DAY_MS)
}

/**
 * The one message Mithra starts itself: a student who has studied before, has been away AWAY_DAYS
 * days or more, and has not been welcomed back since that last study.
 */
export function needsWelcomeBack(input: { lastStudyAt: Date | null; lastWelcomeAt: Date | null; now: Date }): boolean {
  const { lastStudyAt, lastWelcomeAt, now } = input
  if (!lastStudyAt) return false
  if (daysAway(lastStudyAt, now) < AWAY_DAYS) return false
  return !lastWelcomeAt || lastWelcomeAt < lastStudyAt
}

export function welcomeBackText(firstName: string, days: number): string {
  const who = firstName ? `, ${firstName}` : ''
  return `Kure divasam aayallo${who}! ${days} days — good to see you back. No pressure: start with today's topic, or take a quick 5-question warm-up to get going again.`
}

// ── the daily hello ──────────────────────────────────────────────────────────

/** The hour (0–23) in India, where everyone using the app is. */
export function istHour(now: Date): number {
  return Math.floor(((now.getUTCHours() * 60 + now.getUTCMinutes() + 330) / 60) % 24)
}

const partOfDay = (hour: number) => (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening')

/**
 * How a student is doing, so their buddy talks the right way: hype them up when they fly, calm them
 * when scores are low ("tension venda"), and give a friendly telling-off when they keep skipping
 * ("ninte kazhivu waste aakkalle!").
 */
export type StudentVibe = 'flying' | 'steady' | 'struggling' | 'irregular' | 'new'

export function studentVibe(input: { started: boolean; missedLastWeek: number; avgScorePct: number | null; streak: number }): StudentVibe {
  if (!input.started) return 'new'
  if (input.missedLastWeek >= 3) return 'irregular'
  if (input.avgScorePct !== null && input.avgScorePct < 50) return 'struggling'
  if (input.streak >= 5 || (input.avgScorePct ?? 0) >= 80) return 'flying'
  return 'steady'
}

// A student's buddy, in easy Manglish. `{n}` is their first name — never "bro"/"chechi", which guess a gender.
const STUDENT_HELLOS: Record<StudentVibe, string[]> = {
  new: ['Hey {n}! Njan Mithra — ninte study buddy. Tension adikanda, namukku onnichu set aakkam.', 'Hii {n}! Welcome! Enthu doubt undenkilum chodicho, njan ivide undu.'],
  steady: [
    'Hey {n}! Enthokke und vishesham? Tension adikanda, njan koode undu.',
    '{n}, chaya kudicho? Ennal namukku oru cheriya round thudangam!',
    'Hii {n}! Innathe mood engane? Padikkan ready aano?',
    'Hey {n}! Small steps daily — athu mathi. Innu namukku enthu cheyyam?',
  ],
  flying: ['{n}, kidu performance! Streak ingane thanne pokatte. Innathe topic koode theerthal adipoli.', 'Ayyo {n}, you are on fire! Ee speed-il poyal exam nammal pokkum.'],
  struggling: [
    '{n}, tension venda — score kurachu low aayi ennu vechu vishamikkanda. Namukku onnu koode simple aayi nokkam.',
    'Hey {n}, ellarum ithiloode thanne aanu pass aakunnath. Oru cheriya 5-question warm-up cheythalo?',
  ],
  irregular: [
    '{n}, ithu sheri aakilla ketto! Kure divasam miss aayi. Ninte kazhivu waste aakkalle — innu just oru day, deal?',
    'Ente {n}, ingane okke cheythal engane? Exam aduthu varunnu. Innu 20 minutes mathram — njan koode undu.',
  ],
}

// Staff and the owner: one helpful line, then straight to the class. No small talk. `{p}` is "Good morning" etc.
const STAFF_HELLOS = [
  '{p}, {n}. Busy day? Kuzhappamilla, njan ready aakki tharam — here is the class today.',
  '{p}, {n}. What can I take off your plate today? First, the class at a glance.',
  '{p}, {n}. Here is where the class stands — tell me what to sort out.',
]

/** The day's first message. `random` picks the line (injectable for tests). */
export function helloText(mode: CompanionMode, name: string, now: Date, random: () => number = Math.random, vibe: StudentVibe = 'steady'): string {
  const pool = mode === 'coach' ? STUDENT_HELLOS[vibe] : STAFF_HELLOS
  const line = pool[Math.floor(random() * pool.length) % pool.length]
  const text = line.replace('{n}', name || 'there').replace('{p}', partOfDay(istHour(now)))
  return mode === 'coach' ? `${text}\nPick one below, or just ask me any doubt — English or Malayalam.` : text
}

/** Staff's class at a glance, under the hello. */
export interface ClassBriefing {
  programme: string
  started: number
  doneToday: number
  avgAttendance: number | null
  needsAttention: number
  /** Up to five not done today, the most days missed first. */
  behind: { name: string; missed: number }[]
  behindCount: number
}

export function briefingText(b: ClassBriefing | null): string {
  if (!b) return 'There is no Smart Topics class running yet. Ask me anything meanwhile.'
  if (!b.started) return `Nobody in ${b.programme} has started their 90 days yet.`
  const parts = [`**${b.doneToday} of ${b.started}** have finished today's topic in ${b.programme}.`]
  if (b.avgAttendance !== null) parts.push(`Average attendance is **${b.avgAttendance}%**.`)
  if (b.needsAttention) parts.push(`${b.needsAttention} need${b.needsAttention === 1 ? 's' : ''} attention.`)
  return parts.join(' ')
}

/** Top performers (staff's "Who's doing well?"). */
export interface TopCard {
  programme: string
  top: { name: string; score: number; attendancePct: number | null }[]
}

export function topText(card: TopCard | null): string {
  if (!card || !card.top.length) return 'No scores yet — once students finish a few days I can tell you who is doing well.'
  return `The top ${card.top.length} in ${card.programme} by overall score:`
}

export function firstName(name: string | null | undefined): string {
  return (name ?? '').trim().split(/\s+/)[0] ?? ''
}

// ── weak areas ───────────────────────────────────────────────────────────────

export interface DayScore {
  dayNumber: number
  title: string | null
  score: number | null
  total: number | null
}

export interface WeakTopic {
  dayNumber: number
  title: string
  pct: number
}

/** Days whose quick check went under 60%, worst first (up to `limit`). */
export function weakTopics(days: DayScore[], limit = 3): WeakTopic[] {
  return days
    .filter((d) => d.score !== null && d.total)
    .map((d) => ({
      dayNumber: d.dayNumber,
      title: d.title ?? `Day ${d.dayNumber}`,
      pct: Math.round(((d.score ?? 0) / (d.total ?? 1)) * 100),
    }))
    .filter((d) => d.pct < 60)
    .sort((a, b) => a.pct - b.pct || a.dayNumber - b.dayNumber)
    .slice(0, limit)
}

export interface WeakSubject {
  name: string
  pct: number
}

export interface WeakAreas {
  topics: WeakTopic[]
  subjects: WeakSubject[]
  missedDays: number[]
  examPct: number | null
}

/** Subject quizzes averaging under 60%, worst first. */
export function weakSubjects(subjects: { name: string; bestAvg: number | null }[], limit = 3): WeakSubject[] {
  return subjects
    .filter((s): s is { name: string; bestAvg: number } => s.bestAvg !== null && s.bestAvg < 60)
    .map((s) => ({ name: s.name, pct: Math.round(s.bestAvg) }))
    .sort((a, b) => a.pct - b.pct)
    .slice(0, limit)
}

export function weakAreasText(w: WeakAreas): string {
  if (!w.topics.length && !w.subjects.length && !w.missedDays.length) {
    return "Nothing weak stands out yet — keep going. As you finish more days and quizzes I'll spot the topics to work on."
  }
  const parts: string[] = []
  if (w.topics.length) parts.push('These topics need another look.')
  else if (w.subjects.length) parts.push('These subjects need another look.')
  if (w.missedDays.length) parts.push(`You've missed ${w.missedDays.length} day${w.missedDays.length === 1 ? '' : 's'} — catching up on them helps most.`)
  return parts.join(' ')
}

// ── quiz ─────────────────────────────────────────────────────────────────────

/**
 * May a question-bank question go into the practice quiz (which shows the answers)? Daily questions
 * always. One kept for an exam (`exam-<day>`) only once it can no longer spoil that exam for this
 * student: they have taken it, or its window has closed. Never while the exam is locked or open.
 */
export function bankQuestionUsable(use: string | null, currentDay: number, takenExamDays: ReadonlySet<number>): boolean {
  if (!use || use === 'daily') return true
  const m = /^exam-(\d+)$/.exec(use)
  const slot = m ? slotForDay(Number(m[1])) : null
  if (!slot) return false
  const state = examState(slot, currentDay, takenExamDays.has(slot.dayNumber))
  return state === 'taken' || state === 'missed'
}

export interface PoolQuestion {
  id: string
  dayNumber: number
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
}

export interface QuizCard {
  questions: {
    id: string
    dayNumber: number
    text: string
    options: string[]
    correctIndex: number
    explanation: string | null
  }[]
}

/**
 * Five questions from the topics the student has reached, at most two from any one day. Weak days
 * go first, so practice lands where it helps; the rest are a mix. `random` is injectable for tests.
 */
export function pickQuiz(pool: PoolQuestion[], weakDays: number[], random: () => number = Math.random, size = QUIZ_SIZE): QuizCard {
  const usable = pool.filter((q) => q.options.length >= 2 && q.correctIndex >= 0 && q.correctIndex < q.options.length)
  const shuffled = usable
    .map((q) => ({ q, r: random() }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.q)
  const weak = new Set(weakDays)
  const ordered = [...shuffled.filter((q) => weak.has(q.dayNumber)), ...shuffled.filter((q) => !weak.has(q.dayNumber))]
  const perDay = new Map<number, number>()
  const picked: PoolQuestion[] = []
  for (const q of ordered) {
    if (picked.length >= size) break
    const n = perDay.get(q.dayNumber) ?? 0
    if (n >= 2) continue
    perDay.set(q.dayNumber, n + 1)
    picked.push(q)
  }
  // Too few days for the two-per-day rule: fill from what is left.
  for (const q of ordered) {
    if (picked.length >= size) break
    if (!picked.includes(q)) picked.push(q)
  }
  return {
    questions: picked.map(({ id, dayNumber, text, options, correctIndex, explanation }) => ({
      id,
      dayNumber,
      text,
      options,
      correctIndex,
      explanation,
    })),
  }
}

// ── who's behind (staff) ─────────────────────────────────────────────────────

export interface ClassRow {
  appUserId: string
  name: string
  /** Today's mark: done, or still to do. */
  doneToday: boolean
  missedDays: number
  begun: boolean
}

export interface BehindCard {
  programme: string
  total: number
  notDoneToday: { name: string; missed: number }[]
}

/** Started students who haven't finished today's day, the most days missed first. */
export function behindToday(programme: string, rows: ClassRow[]): BehindCard {
  const begun = rows.filter((r) => r.begun)
  const notDone = begun
    .filter((r) => !r.doneToday)
    .sort((a, b) => b.missedDays - a.missedDays || a.name.localeCompare(b.name))
    .map((r) => ({ name: r.name, missed: r.missedDays }))
  return { programme, total: begun.length, notDoneToday: notDone }
}

export function behindText(card: BehindCard): string {
  if (!card.total) return 'Nobody in the class has started their 90 days yet.'
  if (!card.notDoneToday.length) return `Everyone in ${card.programme} has finished today's topic!`
  return `${card.notDoneToday.length} of ${card.total} in ${card.programme} haven't finished today's topic yet.`
}

// ── the AI's brief ───────────────────────────────────────────────────────────

export interface CoachContext {
  name: string
  programme: string | null
  targetExam: string | null
  currentDay: number | null
  today: { title: string; keyFacts: string[]; notes: string | null } | null
  streak: number | null
  weak: WeakTopic[]
  weakSubjects: WeakSubject[]
  vibe: StudentVibe
}

export interface AssistantContext {
  name: string
  programme: string | null
  started: number | null
  doneToday: number | null
  needsAttention: number | null
  avgAttendance: number | null
  /** Not done today, most days missed first. */
  behind: { name: string; missed: number }[]
  top: { name: string; score: number }[]
  /** What content the class programme has so far (Smart Topics → Configure). */
  content: ContentPlan | null
}

/** One day of the programme as staff have filled it in. */
export interface PlanDay {
  dayNumber: number
  hasNotes: boolean
  questions: number
}

export interface ContentPlan {
  totalDays: number
  /** Days with notes and at least one question. */
  ready: number
  /** Day numbers with no day added at all. */
  notAdded: number[]
  noNotes: number[]
  noQuestions: number[]
  /** Exams added: their day and question count. */
  exams: { dayNumber: number; questions: number }[]
}

export function contentPlan(days: PlanDay[], exams: { dayNumber: number; questions: number }[], totalDays: number): ContentPlan {
  const byDay = new Map(days.map((d) => [d.dayNumber, d]))
  const plan: ContentPlan = { totalDays, ready: 0, notAdded: [], noNotes: [], noQuestions: [], exams: [...exams].sort((a, b) => a.dayNumber - b.dayNumber) }
  for (let n = 1; n <= totalDays; n++) {
    const d = byDay.get(n)
    if (!d) plan.notAdded.push(n)
    else {
      if (!d.hasNotes) plan.noNotes.push(n)
      if (!d.questions) plan.noQuestions.push(n)
      if (d.hasNotes && d.questions) plan.ready++
    }
  }
  return plan
}

/** [1,2,3,7,9,10] → "1–3, 7, 9–10". */
export function dayRanges(nums: number[]): string {
  const sorted = [...new Set(nums)].sort((a, b) => a - b)
  const parts: string[] = []
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i]
    while (sorted[i + 1] === sorted[i] + 1) i++
    parts.push(sorted[i] === start ? `${start}` : `${start}–${sorted[i]}`)
  }
  return parts.join(', ')
}

function contentLines(c: ContentPlan): string[] {
  const added = c.totalDays - c.notAdded.length
  const lines = [`Smart Topics content: ${added} of ${c.totalDays} days added; ${c.ready} fully ready (notes and questions).`]
  lines.push(c.notAdded.length ? `Days still to add (${c.notAdded.length}): ${dayRanges(c.notAdded)}` : 'Every day has been added.')
  if (c.noNotes.length) lines.push(`Added but no notes yet (${c.noNotes.length}): ${dayRanges(c.noNotes)}`)
  if (c.noQuestions.length) lines.push(`Added but no questions yet (${c.noQuestions.length}): ${dayRanges(c.noQuestions)}`)
  lines.push(c.exams.length ? `Exams added: ${c.exams.map((e) => `day ${e.dayNumber} (${e.questions} questions)`).join(', ')}` : 'No exams added yet.')
  return lines
}

const NOTES_CHARS = 3500

const COMMON = [
  'You are Mithra, the companion inside the JK DIRECT app, a Kerala PSC coaching centre.',
  'Reply in the language the person wrote in: English, Malayalam, or Malayalam typed in English letters (Manglish).',
  'Keep replies short: two to five sentences, or a few bullet points. No long essays.',
  'Use plain text with simple markdown (**bold**, "- " bullets). No tables, no headings.',
  'Never make up facts, dates, numbers or app features. If you are not sure, say so.',
  'Fees, payments, complaints and personal trouble: kindly say the JK DIRECT office will help, and do not try to settle them yourself.',
  'Use their first name; never "bro", "chechi", "chetta" or anything that guesses whether they are a man or a woman.',
]

const VIBE_TONE: Record<StudentVibe, string> = {
  new: 'They are just starting: make them feel welcome and at ease.',
  steady: 'They are doing fine: keep it relaxed and encouraging.',
  flying: 'They are doing great: hype them up, celebrate the streak, push them to keep it going.',
  struggling: 'Their scores are low: calm them first ("tension venda"), make it feel doable, break things into small steps. Never make them feel bad.',
  irregular:
    'They keep skipping days: like a caring friend, give them a playful telling-off in Manglish ("ithu sheri aakilla ketto!", "ninte kazhivu waste aakkalle!"), then a small, doable plan for today. Firm but warm — never harsh or insulting.',
}

// Students get a buddy who chats a little; once a day it may ask one light question.
const CASUAL_TODAY =
  'This is your first reply to them today: after answering you may add ONE short, light, friendly line in Malayalam or Manglish (e.g. "Chaya kudicho?", "എന്തായിരുന്നു ഇന്നത്തെ പരിപാടി?"). One line only.'
const CASUAL_DONE = 'No casual questions now; only ask something if you need it to answer.'

/** `firstReplyToday`: only then may Mithra add one light, friendly line — never a string of questions. */
export function coachSystemPrompt(ctx: CoachContext, firstReplyToday: boolean): string {
  const lines = [
    ...COMMON,
    "You are one student's study buddy for the PSC exam: clear their doubts, explain simply with an example or a memory trick, and keep them going.",
    'If they send a photo or PDF (a question, a page of notes), read it and answer about it; if it is unreadable, say so kindly.',
    'Answer doubts from the JK DIRECT notes below first; when the notes do not cover it, answer from what you know and keep to the PSC syllabus.',
    'Be their cool, easy-going buddy: warm, a little playful, relaxed ("tension adikanda" energy), with Malayalam or Manglish words where they fit. Keep the answer itself clear.',
    VIBE_TONE[ctx.vibe],
    firstReplyToday ? CASUAL_TODAY : CASUAL_DONE,
    '',
    `Student: ${ctx.name || 'a student'}`,
  ]
  if (ctx.programme) lines.push(`Programme: ${ctx.programme}${ctx.targetExam ? ` (preparing for ${ctx.targetExam})` : ''}`)
  if (ctx.currentDay) lines.push(`They are on day ${ctx.currentDay} of 90.${ctx.streak ? ` Streak: ${ctx.streak} days.` : ''}`)
  if (ctx.weak.length) lines.push(`Weak topics (quick-check score): ${ctx.weak.map((w) => `${w.title} ${w.pct}%`).join('; ')}`)
  if (ctx.weakSubjects.length) lines.push(`Weak subjects (quiz average): ${ctx.weakSubjects.map((w) => `${w.name} ${w.pct}%`).join('; ')}`)
  if (ctx.today) {
    lines.push('', `Today's topic: ${ctx.today.title}`)
    if (ctx.today.keyFacts.length) lines.push('Key facts:', ...ctx.today.keyFacts.map((f) => `- ${f}`))
    if (ctx.today.notes) lines.push('JK DIRECT notes for today:', ctx.today.notes.slice(0, NOTES_CHARS))
  }
  return lines.join('\n')
}

/** Staff and the owner: a professional assistant — solutions, not small talk. */
export function assistantSystemPrompt(ctx: AssistantContext): string {
  const lines = [
    ...COMMON,
    'You are the personal assistant of a JK DIRECT staff member, or of the owner. They are busy: get to the point.',
    'Answer with the facts below, then suggest one or two concrete next steps (who to call, what to re-teach, what to post). Solutions, not chit-chat.',
    'Professional and clear, with at most a light friendly touch. Never ask casual or personal questions.',
    'You cannot change anything in the app yourself; say what they can do and where (content is added in Smart Topics → Configure).',
    'They run JK DIRECT: never send them to "the office" or tell them to ask someone else. If a number is not in the facts below, say plainly that you cannot see it.',
    '',
    `Staff member: ${ctx.name || 'staff'}`,
  ]
  if (ctx.programme && ctx.started !== null) {
    lines.push(`Class programme: ${ctx.programme}`)
    lines.push(
      `Students started: ${ctx.started}; finished today's topic: ${ctx.doneToday ?? 0}; need attention: ${ctx.needsAttention ?? 0}.${ctx.avgAttendance !== null ? ` Average attendance: ${ctx.avgAttendance}%.` : ''}`,
    )
    if (ctx.behind.length) lines.push(`Not done today (days missed): ${ctx.behind.map((b) => `${b.name} (${b.missed})`).join(', ')}`)
    if (ctx.top.length) lines.push(`Top by overall score: ${ctx.top.map((t) => `${t.name} ${t.score}`).join(', ')}`)
  } else {
    lines.push('No Smart Topics class is running yet.')
  }
  if (ctx.content) lines.push(...contentLines(ctx.content))
  return lines.join('\n')
}

/** The recent chat as the AI reads it, then the new message. */
export function conversationText(history: { author: CompanionAuthor; body: string }[], message: string): string {
  const past = history.map((m) => `${m.author === 'me' ? 'Them' : 'Mithra'}: ${m.body}`).join('\n')
  return past ? `Conversation so far:\n${past}\n\nTheir new message:\n${message}` : message
}
