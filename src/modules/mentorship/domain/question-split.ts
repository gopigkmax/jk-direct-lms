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
 *
 * ONE QUESTION, ONE EXAM — even across rows. The bank upload and the questions pulled from the notes can hold the
 * same question twice (different rows). A question's wording is its identity (`questionKey`): the split never gives
 * two questions with the same wording a use, in this topic or any other, so no exam repeats a question another exam
 * already has. The extra copy stays spare and is shown to staff as a duplicate.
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

/**
 * A question's identity: its wording with case, spacing, punctuation and numbering ignored (letters, marks and digits
 * of any script are kept — Malayalam vowel signs are marks). Two rows with the same key are the same question.
 */
export function questionKey(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/^\s*(?:q(?:uestion)?\s*)?\(?\d{1,3}\s*[).:-]\s+/u, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
}

/** Every key a bank question can be recognised by: its English and its Malayalam wording. */
export function questionKeys(q: { text: string; textMl?: string | null }): string[] {
  return [questionKey(q.text), questionKey(q.textMl)].filter((k) => k !== '')
}

/** Keep only the questions whose wording is new: not in `known`, and not earlier in the same list. */
export function dropRepeats<T extends { text: string; textMl?: string | null }>(items: readonly T[], known: readonly { text: string; textMl?: string | null }[]): { fresh: T[]; repeats: number } {
  const seen = new Set(known.flatMap(questionKeys))
  const fresh: T[] = []
  for (const q of items) {
    const keys = questionKeys(q)
    if (keys.length === 0 || keys.some((k) => seen.has(k))) continue
    for (const k of keys) seen.add(k)
    fresh.push(q)
  }
  return { fresh, repeats: items.length - fresh.length }
}

export interface BankItem {
  id: string
  /** null = not sorted into a topic yet. */
  dayNumber: number | null
  /** null = spare. */
  use: string | null
  pendingReview?: boolean
  /** Wording, for spotting the same question twice. Without it a row is treated as unique. */
  text?: string
  textMl?: string | null
}

/**
 * Spare questions that repeat another one: a question that already has a use (or an earlier spare, or an unapproved
 * upload that was approved first) with the same wording. They are never placed. The first of each wording is kept.
 */
export function findRepeats(bank: readonly BankItem[]): Set<string> {
  const repeats = new Set<string>()
  const seen = new Set<string>()
  const keysOf = (q: BankItem) => (q.text === undefined ? [] : questionKeys({ text: q.text, textMl: q.textMl }))
  // Questions already in use claim their wording first, then approved spares in order, then the ones awaiting approval.
  const order = [...bank.filter((q) => q.use !== null), ...bank.filter((q) => q.use === null && !q.pendingReview), ...bank.filter((q) => q.use === null && q.pendingReview)]
  for (const q of order) {
    const keys = keysOf(q)
    if (keys.some((k) => seen.has(k))) {
      if (q.use === null) repeats.add(q.id)
      continue
    }
    for (const k of keys) seen.add(k)
  }
  return repeats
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
  const repeats = findRepeats(bank)
  // Wordings already placed in this run: two spares with the same wording must not both be given a use.
  const placed = new Set<string>()
  const keysOf = (q: BankItem) => (q.text === undefined ? [] : questionKeys({ text: q.text, textMl: q.textMl }))
  for (let topic = 1; topic <= PROGRAMME_DAYS; topic++) {
    const mine = bank.filter((q) => q.dayNumber === topic && !q.pendingReview)
    if (mine.length === 0) continue
    const spare = shuffled(
      mine.filter((q) => q.use === null && !repeats.has(q.id)),
      random,
    )
    for (const { use, count } of quotasFor(topic)) {
      if (locked.has(use)) continue
      const have = mine.filter((q) => q.use === use).length
      let need = Math.max(0, count - have)
      while (need > 0 && spare.length > 0) {
        const next = spare.shift()!
        const keys = keysOf(next)
        if (keys.some((k) => placed.has(k))) continue
        for (const k of keys) placed.add(k)
        assign.push({ id: next.id, dayNumber: topic, use })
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
  /** Approved spares that repeat another question and so will never be placed. */
  repeats: number
}

/** Per topic: how many approved questions it has, how many went to the quick check, the exams or are spare, and how many wait. */
export function summarizeBank(bank: readonly BankItem[]): TopicBankSummary[] {
  const repeated = findRepeats(bank)
  return Array.from({ length: PROGRAMME_DAYS }, (_, i) => {
    const dayNumber = i + 1
    const mine = bank.filter((q) => q.dayNumber === dayNumber && !q.pendingReview)
    const daily = mine.filter((q) => q.use === DAILY).length
    const exams = mine.filter((q) => examDayOf(q.use) !== null).length
    const waiting = bank.filter((q) => q.dayNumber === dayNumber && q.pendingReview).length
    const repeats = mine.filter((q) => repeated.has(q.id)).length
    return { dayNumber, total: mine.length, daily, exams, spare: mine.length - daily - exams, need: topicNeed(dayNumber), waiting, repeats }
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
