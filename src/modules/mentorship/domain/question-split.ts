/**
 * The question bank split — pure, ZERO I/O.
 *
 * Staff upload 100–150 ready-made MCQs per topic (one topic per day). The split gives each question ONE use, so
 * no question is ever asked twice in the programme: the 5-day exam, the mega exams and the final all get
 * different questions. The day's quick check is written by the AI from the notes, not taken from the bank.
 *
 * Per topic:
 *   5-day exam           5   (5 topics × 5 = a 25-question paper; topics 21–25 and 86–90 have none)
 *   mega · day 25        4   for topics 1–25                                   → 100
 *   mega · day 50        3   for the new topics 26–50, 1 for the older 1–25    → 100
 *   mega · day 75        3   for the new topics 51–75, 1 for the odd topics 1–49 (25 of the 50 older ones) → 100
 *   final · day 90       1   for every topic, 2 for 81–90 (never in a mega)    → 100
 *
 * A topic uses 2–12 questions; the rest stay spare. When a topic has too few, the exams are filled in the order
 * students meet them. Uploads nobody has approved yet are left alone.
 */
import { PROGRAMME_DAYS, examSlots, type ExamKind } from './schedule'

export const WINDOW_PER_TOPIC = 5

/** Most questions one topic's bank may hold. */
export const MAX_BANK_PER_TOPIC = 300

/** What a bank question is used for: the exam that opens on that day ('daily' only on questions placed before). */
export type BankUse = 'daily' | `exam-${number}`

export const DAILY: BankUse = 'daily'
export const examUse = (examDay: number): BankUse => `exam-${examDay}`

/** The exam day a use points at, or null for the quick check (or anything unknown). */
export function examDayOf(use: string | null): number | null {
  const m = /^exam-(\d+)$/.exec(use ?? '')
  return m ? Number(m[1]) : null
}

/** How many questions one topic gives to a mega exam or the final (the 100-question papers). */
export function megaShare(examDay: number, topic: number): number {
  if (topic < 1 || topic > examDay) return 0
  switch (examDay) {
    case 25:
      return 4
    case 50:
      return topic > 25 ? 3 : 1
    case 75:
      return topic > 50 ? 3 : topic % 2 === 1 ? 1 : 0
    case 90:
      return topic > 80 ? 2 : 1
    default:
      return 0
  }
}

export interface Quota {
  use: BankUse
  count: number
}

/** Everything one topic gives, in the order it is filled: each exam by day. */
export function quotasFor(topic: number): Quota[] {
  const out: Quota[] = []
  for (const slot of examSlots()) {
    if (topic < slot.coversFrom || topic > slot.coversTo) continue
    const count = slot.kind === 'window' ? WINDOW_PER_TOPIC : megaShare(slot.dayNumber, topic)
    if (count > 0) out.push({ use: examUse(slot.dayNumber), count })
  }
  return out
}

/** How many questions one topic needs in all (its spare questions are what is left over). */
export function topicNeed(topic: number): number {
  return quotasFor(topic).reduce((n, q) => n + q.count, 0)
}

/** How many questions an exam gets from the bank once every topic it covers is full. */
export function examPaperSize(examDay: number): number {
  let n = 0
  for (let t = 1; t <= PROGRAMME_DAYS; t++) n += quotasFor(t).find((q) => q.use === examUse(examDay))?.count ?? 0
  return n
}

export interface BankItem {
  id: string
  /** null = not sorted into a topic yet. */
  dayNumber: number | null
  /** null = spare. */
  use: string | null
  pendingReview?: boolean
}

export interface Shortfall {
  dayNumber: number
  use: BankUse
  missing: number
}

export interface SplitPlan {
  /** Spare questions that now get a use. Questions that already have one are never moved. */
  assign: { id: string; dayNumber: number; use: BankUse }[]
  /** Places that could not be filled because the topic ran out (only topics that have a bank). */
  short: Shortfall[]
}

/** Fisher–Yates with an injectable random source. */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * Give spare questions a use, topic by topic, up to each quota. Only fills what is still missing, so it can be run
 * again after more questions are uploaded. `locked` uses (an exam students have already sat) get nothing new.
 */
export function planSplit(bank: readonly BankItem[], opts: { locked?: ReadonlySet<string>; random?: () => number } = {}): SplitPlan {
  const locked = opts.locked ?? new Set<string>()
  const random = opts.random ?? Math.random
  const assign: SplitPlan['assign'] = []
  const short: Shortfall[] = []
  for (let topic = 1; topic <= PROGRAMME_DAYS; topic++) {
    const mine = bank.filter((q) => q.dayNumber === topic && !q.pendingReview)
    if (mine.length === 0) continue
    const spare = shuffled(
      mine.filter((q) => q.use === null),
      random,
    )
    for (const { use, count } of quotasFor(topic)) {
      if (locked.has(use)) continue
      const have = mine.filter((q) => q.use === use).length
      let need = Math.max(0, count - have)
      while (need > 0 && spare.length > 0) {
        assign.push({ id: spare.shift()!.id, dayNumber: topic, use })
        need -= 1
      }
      if (need > 0) short.push({ dayNumber: topic, use, missing: need })
    }
  }
  return { assign, short }
}

export interface TopicBankSummary {
  dayNumber: number
  total: number
  daily: number
  exams: number
  spare: number
  /** What the topic needs in all (quick check + its exams). */
  need: number
  /** Questions collected or uploaded that staff have not approved yet. */
  waiting: number
}

/** Per topic: how many approved questions it has, how many went to the quick check, the exams or are spare, and how many wait. */
export function summarizeBank(bank: readonly BankItem[]): TopicBankSummary[] {
  return Array.from({ length: PROGRAMME_DAYS }, (_, i) => {
    const dayNumber = i + 1
    const mine = bank.filter((q) => q.dayNumber === dayNumber && !q.pendingReview)
    const daily = mine.filter((q) => q.use === DAILY).length
    const exams = mine.filter((q) => examDayOf(q.use) !== null).length
    const waiting = bank.filter((q) => q.dayNumber === dayNumber && q.pendingReview).length
    return { dayNumber, total: mine.length, daily, exams, spare: mine.length - daily - exams, need: topicNeed(dayNumber), waiting }
  })
}

/** One topic's share of one exam: how many it needs, has, and could get from approved spares. */
export interface ExamTopicPlan {
  dayNumber: number
  need: number
  placed: number
  ready: number
}

export interface ExamPlan {
  dayNumber: number
  kind: ExamKind
  coversFrom: number
  coversTo: number
  need: number
  placed: number
  ready: number
  /** Students have sat it: nothing more is added. */
  locked: boolean
  topics: ExamTopicPlan[]
}

/** Every exam with what each of its topics still needs: the split, laid out for people to read. */
export function examPlans(bank: readonly BankItem[], opts: { locked?: ReadonlySet<string> } = {}): ExamPlan[] {
  const { assign } = planSplit(bank, { locked: opts.locked, random: () => 0 })
  return examSlots().map((slot) => {
    const use = examUse(slot.dayNumber)
    const topics: ExamTopicPlan[] = []
    for (let t = slot.coversFrom; t <= slot.coversTo; t++) {
      const need = quotasFor(t).find((x) => x.use === use)?.count ?? 0
      if (need === 0) continue
      topics.push({
        dayNumber: t,
        need,
        placed: bank.filter((x) => x.dayNumber === t && x.use === use).length,
        ready: assign.filter((a) => a.dayNumber === t && a.use === use).length,
      })
    }
    const sum = (k: 'need' | 'placed' | 'ready') => topics.reduce((n, x) => n + x[k], 0)
    return { dayNumber: slot.dayNumber, kind: slot.kind, coversFrom: slot.coversFrom, coversTo: slot.coversTo, need: sum('need'), placed: sum('placed'), ready: sum('ready'), locked: opts.locked?.has(use) ?? false, topics }
  })
}

const sameWording = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

/**
 * The AI's daily-quiz questions that stand in where a topic has too few real ones (printed in the notes or
 * uploaded) for its exams: only as many as are missing, and none the bank already holds.
 */
export function gapFill<T extends { dayNumber: number; text: string }>(bank: readonly { dayNumber: number | null; text: string; textMl?: string | null }[], quiz: readonly T[]): T[] {
  const held = new Set(bank.flatMap((q) => [q.text, q.textMl ?? q.text].map(sameWording)))
  const out: T[] = []
  for (let topic = 1; topic <= PROGRAMME_DAYS; topic++) {
    const missing = topicNeed(topic) - bank.filter((q) => q.dayNumber === topic).length
    if (missing <= 0) continue
    // From the END of the quiz: the notes' printed questions come first in it, and those belong to "Collect".
    out.push(...quiz.filter((q) => q.dayNumber === topic && !held.has(sameWording(q.text))).slice(-missing))
  }
  return out
}
