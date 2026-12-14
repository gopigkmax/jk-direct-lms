import { describe, expect, it } from 'vitest'
import { examSlots } from './schedule'
import { examDayOf, examPaperSize, examUse, megaShare, planSplit, quotasFor, summarizeBank, topicNeed, type BankItem, examPlans } from './question-split'

const bankFor = (topic: number, n: number, prefix = 'q'): BankItem[] => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${topic}-${i}`, dayNumber: topic, use: null }))
const fullBank = (n = 100) => Array.from({ length: 90 }, (_, i) => bankFor(i + 1, n)).flat()

describe('the papers', () => {
  it('every mega and the final is exactly 100 questions', () => {
    for (const d of [25, 50, 75, 90]) expect(examPaperSize(d)).toBe(100)
  })

  it('every 5-day exam is 25 questions, 5 from each of its topics', () => {
    for (const slot of examSlots().filter((s) => s.kind === 'window')) expect(examPaperSize(slot.dayNumber)).toBe(25)
  })

  it('older topics get fewer questions in each later mega', () => {
    expect([25, 50, 75].map((d) => megaShare(d, 3))).toEqual([4, 1, 1])
    expect([25, 50, 75].map((d) => megaShare(d, 4))).toEqual([4, 1, 0])
    expect([50, 75].map((d) => megaShare(d, 30))).toEqual([3, 0])
    expect(megaShare(75, 60)).toBe(3)
  })

  it('the final has every topic at least once, and 2 from the topics no mega covered', () => {
    for (let t = 1; t <= 90; t++) expect(megaShare(90, t)).toBe(t > 80 ? 2 : 1)
  })
})

describe('a topic', () => {
  it('topic 1: its 5-day exam, then 4 / 1 / 1 / 1 in the megas (the quick check comes from the notes)', () => {
    expect(quotasFor(1)).toEqual([
      { use: 'exam-5', count: 5 },
      { use: 'exam-25', count: 4 },
      { use: 'exam-50', count: 1 },
      { use: 'exam-75', count: 1 },
      { use: 'exam-90', count: 1 },
    ])
    expect(topicNeed(1)).toBe(12)
  })

  it('topics 86–90 have no 5-day exam, only the final', () => {
    expect(quotasFor(88)).toEqual([{ use: 'exam-90', count: 2 }])
  })

  it('no topic needs more than 12', () => {
    for (let t = 1; t <= 90; t++) expect(topicNeed(t)).toBeLessThanOrEqual(12)
  })
})

describe('planSplit', () => {
  it('gives every question at most one use, and fills every place from a full bank', () => {
    const bank = fullBank()
    const { assign, short } = planSplit(bank, { random: () => 0.5 })
    expect(short).toEqual([])
    expect(new Set(assign.map((a) => a.id)).size).toBe(assign.length)
    // each assigned question belongs to the topic it is used for
    for (const a of assign) expect(a.id.startsWith(`q${a.dayNumber}-`)).toBe(true)
    const perUse = new Map<string, number>()
    for (const a of assign) perUse.set(a.use, (perUse.get(a.use) ?? 0) + 1)
    expect(perUse.get('daily')).toBeUndefined()
    for (const d of [25, 50, 75, 90]) expect(perUse.get(examUse(d))).toBe(100)
    expect(perUse.get('exam-5')).toBe(25)
  })

  it('never moves a question that already has a use, and only tops up what is missing', () => {
    const bank = bankFor(1, 30)
    for (let i = 0; i < 10; i++) bank[i].use = 'daily' // placed before the quick check moved to the notes
    bank[10].use = 'exam-5'
    const { assign } = planSplit(bank, { random: () => 0 })
    expect(assign.some((a) => bank.findIndex((b) => b.id === a.id) <= 10)).toBe(false)
    expect(assign.filter((a) => a.use === 'daily')).toHaveLength(0)
    expect(assign.filter((a) => a.use === 'exam-5')).toHaveLength(4)
    expect(assign).toHaveLength(12 - 1)
  })

  it('a short topic fills the exams in order and reports the rest', () => {
    const { assign, short } = planSplit(bankFor(1, 7))
    expect(assign.filter((a) => a.use === 'exam-5')).toHaveLength(5)
    expect(assign.filter((a) => a.use === 'exam-25')).toHaveLength(2)
    expect(short[0]).toEqual({ dayNumber: 1, use: 'exam-25', missing: 2 })
    expect(short.map((s) => s.use)).toEqual(['exam-25', 'exam-50', 'exam-75', 'exam-90'])
  })

  it('leaves uploads nobody has approved, and unsorted ones', () => {
    const bank = bankFor(1, 3)
    bank[0].pendingReview = true
    bank[1].dayNumber = null
    expect(planSplit(bank).assign.map((a) => a.id)).toEqual(['q1-2'])
  })

  it('leaves an exam students have sat alone', () => {
    const { assign, short } = planSplit(bankFor(1, 40), { locked: new Set(['exam-5']) })
    expect(assign.some((a) => a.use === 'exam-5')).toBe(false)
    expect(short).toEqual([])
  })

  it('skips topics with no bank at all', () => {
    expect(planSplit([])).toEqual({ assign: [], short: [] })
  })
})

describe('summarizeBank', () => {
  it('counts the quick check, exams and spares per topic', () => {
    const bank: BankItem[] = [...bankFor(2, 5)]
    bank[0].use = 'daily'
    bank[1].use = 'exam-5'
    const row = summarizeBank(bank)[1]
    expect(row).toEqual({ dayNumber: 2, total: 5, waiting: 0, daily: 1, exams: 1,spare: 3, need: 11 })
  })

  it('reads the exam day out of a use', () => {
    expect([examDayOf('exam-25'), examDayOf('daily'), examDayOf(null)]).toEqual([25, null, null])
  })
})

describe('examPlans', () => {
  it('lays out every exam with what its topics have, can get and lack', () => {
    const bank = Array.from({ length: 7 }, (_, i) => ({ id: `q${i}`, dayNumber: 1, use: i === 0 ? 'exam-5' : null }))
    const plans = examPlans(bank)
    expect(plans).toHaveLength(18)
    expect(plans[0]).toMatchObject({ dayNumber: 5, need: 25, placed: 1, ready: 4 })
    expect(plans[0].topics[0]).toEqual({ dayNumber: 1, need: 5, placed: 1, ready: 4 })
    expect(plans.find((p) => p.dayNumber === 25)).toMatchObject({ need: 100, ready: 2 })
    expect(plans.reduce((n, p) => n + p.need, 0)).toBe(750)
    expect(examPlans(bank, { locked: new Set(['exam-5']) })[0]).toMatchObject({ locked: true, ready: 0 })
  })
})
